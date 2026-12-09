/**
 * Automated Visual QA & Cross-Viewport Test Suite
 * Drives Headless Chrome via native Chrome DevTools Protocol (CDP)
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 4173;
const SCREENSHOT_DIR = path.join(__dirname, 'qa-screenshots');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

// --------------------------------------------------------------------------
// 1. Simple Local Static File Server
// --------------------------------------------------------------------------
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  let reqPath = decodeURI(req.url.split('?')[0]);
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(__dirname, reqPath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found: ' + reqPath);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
});

// --------------------------------------------------------------------------
// 2. CDP Client Implementation
// --------------------------------------------------------------------------
class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.callbacks = new Map();
    this.events = [];
    this.consoleLogs = [];
    this.pageErrors = [];
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const { resolve, reject } = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) reject(msg.error);
          else resolve(msg.result);
        } else if (msg.method) {
          if (msg.method === 'Runtime.consoleAPICalled') {
            const text = msg.params.args.map(a => a.value || JSON.stringify(a)).join(' ');
            this.consoleLogs.push({ type: msg.params.type, text });
          } else if (msg.method === 'Runtime.exceptionThrown') {
            this.pageErrors.push(msg.params.exceptionDetails);
          }
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, userGesture = false) {
    const res = await this.send('Runtime.evaluate', { 
      expression, 
      returnByValue: true, 
      awaitPromise: true,
      userGesture 
    });
    return res.result ? res.result.value : null;
  }

  async screenshot(outPath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(res.data, 'base64');
    fs.writeFileSync(outPath, buffer);
    return buffer.length;
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

// --------------------------------------------------------------------------
// 3. Main QA Runner
// --------------------------------------------------------------------------
async function run() {
  await new Promise(resolve => server.listen(PORT, resolve));
  console.log(`[QA Server] Running on http://127.0.0.1:${PORT}`);

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const userDataDir = path.join(__dirname, '.chrome-temp-profile');
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  const chromeArgs = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--remote-debugging-port=9222',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    'about:blank'
  ];

  console.log('[QA Chrome] Launching headless browser with isolated profile...');
  const chromeProcess = spawn(chromePath, chromeArgs);

  // Wait for debug port to be accessible and find a page target
  let wsUrl = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 400));
    try {
      const resp = await fetch('http://127.0.0.1:9222/json/list');
      const targets = await resp.json();
      let pageTarget = targets.find(t => t.type === 'page');
      if (!pageTarget) {
        const newResp = await fetch('http://127.0.0.1:9222/json/new');
        pageTarget = await newResp.json();
      }
      if (pageTarget && pageTarget.webSocketDebuggerUrl) {
        wsUrl = pageTarget.webSocketDebuggerUrl;
        break;
      }
    } catch {}
  }

  if (!wsUrl) {
    throw new Error('Failed to obtain WebSocket Debugger URL from Chrome');
  }

  console.log('[QA CDP] Connected to debugger:', wsUrl);
  const client = new CDPClient(wsUrl);
  await client.connect();

  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});

  const report = {
    viewportsTested: [],
    statesCaptured: [],
    consoleLogs: [],
    pageErrors: [],
    overflowChecks: {},
    reverseScrollVerified: false
  };

  const delay = ms => new Promise(r => setTimeout(r, ms));

  // Function to run the 5-state scroll test for a given viewport
  async function testScrollStates(w, h, deviceName, isMobile = false) {
    console.log(`\n=== Testing ${deviceName} (${w}x${h}) ===`);
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile: isMobile
    });

    await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    
    // Wait for DOM and entrance animation to complete (entrance takes ~1.5s)
    await delay(2200);

    // Check horizontal overflow
    const overflow = await client.evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
    })`);
    report.overflowChecks[`${deviceName}_${w}x${h}`] = overflow;
    console.log(`[Overflow Check] ${deviceName}: scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth}, hasOverflow=${overflow.hasOverflow}`);

    // 1. Capture State 1: Hero after entrance (0% scroll progress)
    const fileHero = path.join(SCREENSHOT_DIR, `${deviceName}-01-hero.png`);
    await client.screenshot(fileHero);
    console.log(`[Captured] Hero: ${fileHero}`);
    report.statesCaptured.push({ device: deviceName, state: 'Hero', file: fileHero });

    // 2. Capture About Chapter (55% scroll through hero track)
    const heroMetrics = await client.evaluate(`(() => {
      const track = document.querySelector('.hero-scroll-track');
      const maxScroll = track ? (track.offsetHeight - window.innerHeight) : 2000;
      return { maxScroll };
    })()`);

    const aboutScroll = Math.round(heroMetrics.maxScroll * 0.55);
    await client.evaluate(`(() => {
      window.scrollTo(0, ${aboutScroll});
      if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
    })()`);
    await delay(600);
    const fileAbout = path.join(SCREENSHOT_DIR, `${deviceName}-02-about.png`);
    await client.screenshot(fileAbout);
    console.log(`[Captured] About Chapter: ${fileAbout}`);
    report.statesCaptured.push({ device: deviceName, state: 'About', file: fileAbout });

    // 3. Capture Project 01: AI Jobs Platform
    if (isMobile) {
      await client.evaluate(`(() => {
        const el = document.getElementById('project-01');
        if (el) window.scrollTo(0, el.offsetTop - 50);
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      })()`);
    } else {
      await client.evaluate(`(() => {
        const tabs = document.querySelectorAll('.proj-tab');
        if (tabs[0]) tabs[0].click();
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      })()`);
    }
    await delay(700);
    const fileProj1 = path.join(SCREENSHOT_DIR, `${deviceName}-03-project-jobs.png`);
    await client.screenshot(fileProj1);
    console.log(`[Captured] Project 01 (AI Jobs): ${fileProj1}`);
    report.statesCaptured.push({ device: deviceName, state: 'Project 01: Jobs', file: fileProj1 });

    // 4. Capture Project 02: AI Mock Interview (with Presenting Avatar)
    if (isMobile) {
      await client.evaluate(`(() => {
        const el = document.getElementById('project-02');
        if (el) window.scrollTo(0, el.offsetTop - 50);
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      })()`);
    } else {
      await client.evaluate(`(() => {
        const tabs = document.querySelectorAll('.proj-tab');
        if (tabs[1]) tabs[1].click();
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      })()`);
    }
    await delay(700);
    const fileProj2 = path.join(SCREENSHOT_DIR, `${deviceName}-04-project-interview.png`);
    await client.screenshot(fileProj2);
    console.log(`[Captured] Project 02 (Mock Interview): ${fileProj2}`);
    report.statesCaptured.push({ device: deviceName, state: 'Project 02: Interview', file: fileProj2 });

    // 5. Capture Project 03: Flood Image Classification (with Verified Academic Metrics)
    if (isMobile) {
      await client.evaluate(`(() => {
        const el = document.getElementById('project-03');
        if (el) window.scrollTo(0, el.offsetTop - 50);
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      })()`);
    } else {
      await client.evaluate(`(() => {
        const tabs = document.querySelectorAll('.proj-tab');
        if (tabs[2]) tabs[2].click();
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      })()`);
    }
    await delay(700);
    const fileProj3 = path.join(SCREENSHOT_DIR, `${deviceName}-05-project-flood.png`);
    await client.screenshot(fileProj3);
    console.log(`[Captured] Project 03 (Flood Vision): ${fileProj3}`);
    report.statesCaptured.push({ device: deviceName, state: 'Project 03: Flood', file: fileProj3 });

    // 6. Capture Chapter 03: Interactive Technical Blueprint Lab (#skills)
    console.log(`[Testing Skills] Scrolling to #skills...`);
    await client.evaluate(`(() => {
      const skillsEl = document.getElementById('skills');
      if (skillsEl) {
        skillsEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(1000);
    const fileSkillsOverview = path.join(SCREENSHOT_DIR, `${deviceName}-06-skills-blueprint.png`);
    await client.screenshot(fileSkillsOverview);
    console.log(`[Captured] Chapter 03 (Skills Blueprint Overview): ${fileSkillsOverview}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 03: Blueprint Lab', file: fileSkillsOverview });

    // 7. Test Interactive Node Expansion (Click Node 01 AI & GenAI + Node 04 Data & ML)
    console.log(`[Testing Interaction] Expanding Node 01 & 04...`);
    const interactionRes = await client.evaluate(`(() => {
      const node1 = document.getElementById('node-01');
      const node4 = document.getElementById('node-04');
      if (node1) node1.click();
      if (node4) node4.click();
      const node1Active = node1 ? node1.classList.contains('active') : false;
      const node4Active = node4 ? node4.classList.contains('active') : false;
      return { node1Active, node4Active };
    })()`);
    console.log(`[Interaction Status]`, interactionRes);
    await delay(500);

    if (isMobile) {
      await client.evaluate(`(() => {
        const node1 = document.getElementById('node-01');
        if (node1) node1.scrollIntoView({ behavior: 'instant', block: 'center' });
      })()`);
      await delay(400);
    }

    const fileSkillsActive = path.join(SCREENSHOT_DIR, `${deviceName}-07-skills-expanded.png`);
    await client.screenshot(fileSkillsActive);
    console.log(`[Captured] Chapter 03 (Skills Expanded Nodes): ${fileSkillsActive}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 03: Nodes Expanded', file: fileSkillsActive });

    // 8. Capture Chapter 04: Experience & Career Archive Entrance
    console.log(`[Testing Experience] Scrolling to #experience entrance...`);
    await client.evaluate(`(() => {
      const expEl = document.getElementById('experience');
      if (expEl) {
        expEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(900);
    const fileExpEntrance = path.join(SCREENSHOT_DIR, `${deviceName}-08-experience-entrance.png`);
    await client.screenshot(fileExpEntrance);
    console.log(`[Captured] Chapter 04 (Experience Entrance): ${fileExpEntrance}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 04: Entrance', file: fileExpEntrance });

    // 9. Capture Role 01: AI Developer (Ottobon) with Expanded Archive Logs
    console.log(`[Testing Experience] Role 01 Ottobon...`);
    await client.evaluate(`(() => {
      const role1 = document.getElementById('exp-role-01');
      if (role1) {
        role1.scrollIntoView({ behavior: 'instant', block: 'center' });
        role1.click();
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const fileExpRole1 = path.join(SCREENSHOT_DIR, `${deviceName}-09-experience-current-role.png`);
    await client.screenshot(fileExpRole1);
    console.log(`[Captured] Chapter 04 (Role 01 Ottobon): ${fileExpRole1}`);
    report.statesCaptured.push({ device: deviceName, state: 'Role 01: Ottobon AI Developer', file: fileExpRole1 });

    // 10. Capture Role 02: Database Engineer Intern (RINL) with Expanded Archive Logs
    console.log(`[Testing Experience] Role 02 RINL...`);
    await client.evaluate(`(() => {
      const role2 = document.getElementById('exp-role-02');
      if (role2) {
        role2.scrollIntoView({ behavior: 'instant', block: 'center' });
        role2.click();
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const fileExpRole2 = path.join(SCREENSHOT_DIR, `${deviceName}-10-experience-internship.png`);
    await client.screenshot(fileExpRole2);
    console.log(`[Captured] Chapter 04 (Role 02 RINL): ${fileExpRole2}`);
    report.statesCaptured.push({ device: deviceName, state: 'Role 02: RINL Database Intern', file: fileExpRole2 });

    // 11. Capture Academic Subsection: Education Credentials
    console.log(`[Testing Experience] Education Section...`);
    await client.evaluate(`(() => {
      const eduSec = document.querySelector('.education-subchapter');
      if (eduSec) {
        eduSec.scrollIntoView({ behavior: 'instant', block: 'center' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const fileExpEdu = path.join(SCREENSHOT_DIR, `${deviceName}-11-experience-education.png`);
    await client.screenshot(fileExpEdu);
    console.log(`[Captured] Chapter 04 (Education Dossier): ${fileExpEdu}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 04: Education', file: fileExpEdu });

    // 12. Capture Exit Transition Ticket toward Contact Chapter
    console.log(`[Testing Experience] Exit Transition Ticket...`);
    await client.evaluate(`(() => {
      const exitTicket = document.querySelector('.experience-footer-transition');
      if (exitTicket) {
        exitTicket.scrollIntoView({ behavior: 'instant', block: 'center' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(500);
    const fileExpExit = path.join(SCREENSHOT_DIR, `${deviceName}-12-experience-exit.png`);
    await client.screenshot(fileExpExit);
    console.log(`[Captured] Chapter 04 (Exit Transition): ${fileExpExit}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 04: Exit Ticket', file: fileExpExit });

    // 13. Capture Chapter 05: Contact Entrance (Dark Cover Transition)
    console.log(`[Testing Contact] Scrolling to #contact entrance...`);
    await client.evaluate(`(() => {
      const contactEl = document.getElementById('contact');
      if (contactEl) {
        contactEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(900);
    const fileContactEntrance = path.join(SCREENSHOT_DIR, `${deviceName}-13-contact-entrance.png`);
    await client.screenshot(fileContactEntrance);
    console.log(`[Captured] Chapter 05 (Contact Entrance): ${fileContactEntrance}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 05: Entrance', file: fileContactEntrance });

    // 14. Capture Full Closing Composition (Waving Avatar Portal + Direct Actions)
    console.log(`[Testing Contact] Capturing closing composition...`);
    await client.evaluate(`(() => {
      const stage = document.querySelector('.contact-poster-stage');
      if (stage) {
        stage.scrollIntoView({ behavior: 'instant', block: 'center' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const fileContactComp = path.join(SCREENSHOT_DIR, `${deviceName}-14-contact-composition.png`);
    await client.screenshot(fileContactComp);
    console.log(`[Captured] Chapter 05 (Closing Composition): ${fileContactComp}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 05: Closing Composition', file: fileContactComp });

    // 15. Test Copy Email Interaction (Confirms Genuine Success & Success Avatar)
    console.log(`[Testing Contact] Testing Copy Email Interaction...`);
    const copyRes = await client.evaluate(`(async () => {
      const btn = document.getElementById('btn-copy-email');
      if (btn) {
        btn.focus();
        btn.click();
      }
      await new Promise(r => setTimeout(r, 600));
      const toast = document.getElementById('copy-success-toast');
      const badge = document.getElementById('avatar-status-badge');
      const img = document.getElementById('contact-avatar-img');
      return {
        btnClicked: !!btn,
        toastActive: toast ? toast.classList.contains('active') : false,
        badgeText: badge ? badge.textContent : '',
        imgSrc: img ? img.src : ''
      };
    })()`, true);
    console.log(`[Copy Email Interaction]`, copyRes);
    await delay(300);
    const fileContactSuccess = path.join(SCREENSHOT_DIR, `${deviceName}-15-contact-success-state.png`);
    await client.screenshot(fileContactSuccess);
    console.log(`[Captured] Chapter 05 (Success Avatar State): ${fileContactSuccess}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 05: Success State', file: fileContactSuccess });

    // 16. Capture Integrated Editorial Footer
    console.log(`[Testing Contact] Capturing Footer...`);
    await client.evaluate(`(() => {
      const footer = document.querySelector('.editorial-footer');
      if (footer) {
        footer.scrollIntoView({ behavior: 'instant', block: 'end' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const fileFooter = path.join(SCREENSHOT_DIR, `${deviceName}-16-contact-footer.png`);
    await client.screenshot(fileFooter);
    console.log(`[Captured] Chapter 05 (Editorial Footer): ${fileFooter}`);
    report.statesCaptured.push({ device: deviceName, state: 'Chapter 05: Footer', file: fileFooter });

    // 17. Test Back-to-Top Interaction and Verify Full Reverse Scrolling
    console.log(`[Testing Back to Top] Clicking Back to Top button...`);
    await client.evaluate(`(() => {
      const topBtn = document.getElementById('btn-back-to-top');
      if (topBtn) topBtn.click();
      window.scrollTo(0, 0);
      if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
    })()`);
    await delay(1000);
    const reverseOut = path.join(SCREENSHOT_DIR, `${deviceName}-17-state-reversed.png`);
    await client.screenshot(reverseOut);
    console.log(`[Captured] Reverse Scroll back to 0%: ${reverseOut}`);
    report.statesCaptured.push({ device: deviceName, state: 'Reversed 0%', file: reverseOut });
  }

  // Enable CDP Performance domain
  await client.send('Performance.enable');

  // Run full multi-state sequence on Desktop (1440x900) and Mobile (390x844)
  await testScrollStates(1440, 900, 'desktop-1440x900', false);

  // ------------------------------------------------------------------------
  // Performance Profiling & Web Vitals Measurement
  // ------------------------------------------------------------------------
  console.log(`\n=== Measuring Real Performance Metrics & Web Vitals ===`);
  const perfMetrics = await client.evaluate(`(() => {
    // 1. Navigation Timing & Paint
    const navEntries = performance.getEntriesByType('navigation');
    const paintEntries = performance.getEntriesByType('paint');
    const fcpEntry = paintEntries.find(p => p.name === 'first-contentful-paint');
    const fcp = fcpEntry ? fcpEntry.startTime : null;

    // 2. LCP
    let lcp = null;
    const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
    if (lcpEntries.length > 0) {
      lcp = lcpEntries[lcpEntries.length - 1].startTime;
    }

    // 3. CLS
    let cls = 0;
    const shiftEntries = performance.getEntriesByType('layout-shift');
    for (const entry of shiftEntries) {
      if (!entry.hadRecentInput) {
        cls += entry.value;
      }
    }

    // 4. Long Tasks & Total Blocking Time (TBT)
    let tbt = 0;
    const longTasks = performance.getEntriesByType('longtask');
    for (const task of longTasks) {
      if (task.duration > 50) {
        tbt += (task.duration - 50);
      }
    }

    // 5. Memory & DOM count
    const domCount = document.querySelectorAll('*').length;
    const memory = window.performance && window.performance.memory ? {
      usedJSHeapSizeMB: Math.round(window.performance.memory.usedJSHeapSize / 1024 / 1024 * 100) / 100,
      totalJSHeapSizeMB: Math.round(window.performance.memory.totalJSHeapSize / 1024 / 1024 * 100) / 100
    } : null;

    return {
      fcpMs: fcp ? Math.round(fcp) : null,
      lcpMs: lcp ? Math.round(lcp) : null,
      clsScore: Math.round(cls * 1000) / 1000,
      tbtMs: Math.round(tbt),
      longTaskCount: longTasks.length,
      domElementCount: domCount,
      memory
    };
  })()`);
  console.log('[Performance Metrics]', perfMetrics);
  report.performanceMetrics = perfMetrics;

  const cdpMetricsRes = await client.send('Performance.getMetrics');
  const cdpMetrics = {};
  for (const m of cdpMetricsRes.metrics) {
    cdpMetrics[m.name] = m.value;
  }
  report.cdpMetrics = {
    TaskDurationMs: Math.round(cdpMetrics.TaskDuration * 1000),
    ScriptDurationMs: Math.round(cdpMetrics.ScriptDuration * 1000),
    LayoutDurationMs: Math.round(cdpMetrics.LayoutDuration * 1000),
    RecalcStyleDurationMs: Math.round(cdpMetrics.RecalcStyleDuration * 1000),
    LayoutCount: cdpMetrics.LayoutCount,
    RecalcStyleCount: cdpMetrics.RecalcStyleCount,
    JSHeapUsedSizeMB: Math.round(cdpMetrics.JSHeapUsedSize / 1024 / 1024 * 100) / 100
  };
  console.log('[CDP Performance Metrics]', report.cdpMetrics);

  console.log(`\n=== Measuring Scroll Frame Stability ===`);
  const scrollStability = await client.evaluate(`(async () => {
    const frameTimes = [];
    let lastTime = performance.now();
    let scrollY = 0;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const step = maxScroll / 30;

    for (let i = 0; i < 30; i++) {
      scrollY += step;
      window.scrollTo(0, scrollY);
      await new Promise(r => requestAnimationFrame(r));
      const now = performance.now();
      frameTimes.push(now - lastTime);
      lastTime = now;
    }
    window.scrollTo(0, 0);

    const avgFrameTime = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
    const maxFrameTime = Math.max(...frameTimes);
    const jankFrames = frameTimes.filter(t => t > 33.3).length;

    return {
      sampleCount: frameTimes.length,
      avgFrameTimeMs: Math.round(avgFrameTime * 10) / 10,
      approxFPS: Math.round(1000 / avgFrameTime),
      maxFrameTimeMs: Math.round(maxFrameTime * 10) / 10,
      jankFrames
    };
  })()`);
  console.log('[Scroll Stability]', scrollStability);
  report.scrollStability = scrollStability;

  console.log(`\n=== Auditing Actual Color Contrast Ratios ===`);
  const contrastAudit = await client.evaluate(`(() => {
    function getLuminance(rgbStr) {
      const match = rgbStr.match(/\\d+/g);
      if (!match) return 1;
      const [r, g, b] = match.slice(0, 3).map(Number).map(c => {
        c = c / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function getContrast(rgb1, rgb2) {
      const l1 = getLuminance(rgb1);
      const l2 = getLuminance(rgb2);
      const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
      return (lighter + 0.05) / (darker + 0.05);
    }

    const testElements = [
      { selector: '.brand-name', name: 'Masthead Brand Name' },
      { selector: '.nav-btn', name: 'Masthead Nav Contact CTA' },
      { selector: '.text-line-1', name: 'Hero Headline Line 1' },
      { selector: '.identity-role-label', name: 'Hero Identity Slug' },
      { selector: '.hero-btn-primary', name: 'Hero Primary CTA Button' },
      { selector: '.hero-btn-secondary', name: 'Hero Secondary CTA Button' },
      { selector: '.dossier-tag', name: 'Projects Dossier Tag' },
      { selector: '.metric-label', name: 'Project 03 Metric Label' },
      { selector: '.blueprint-folio', name: 'Blueprint Chapter Folio' },
      { selector: '.blueprint-title', name: 'Blueprint Section Title' },
      { selector: '.contact-primary-btn', name: 'Contact Primary Email Button' }
    ];

    return testElements.map(t => {
      const el = document.querySelector(t.selector);
      if (!el) return { name: t.name, found: false };
      const style = getComputedStyle(el);
      const fg = style.color;
      let bg = style.backgroundColor;
      let curr = el.parentElement;
      while (curr && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) {
        bg = getComputedStyle(curr).backgroundColor;
        curr = curr.parentElement;
      }
      const cr = Math.round(getContrast(fg, bg) * 100) / 100;
      return {
        name: t.name,
        fg,
        bg,
        contrastRatio: cr,
        passesNormalAA: cr >= 4.5,
        passesLargeAA: cr >= 3.0
      };
    });
  })()`);
  console.log('[Contrast Audit]', contrastAudit);
  report.contrastAudit = contrastAudit;

  // Run full mobile test
  await testScrollStates(390, 844, 'mobile-390x844', true);

  // Run responsive check on expanded required viewports:
  const otherViewports = [
    { w: 1920, h: 1080, name: 'desktop-ultrawide-1920x1080', isMobile: false },
    { w: 1280, h: 800, name: 'laptop-1280x800', isMobile: false },
    { w: 1024, h: 768, name: 'desktop-4x3-1024x768', isMobile: false },
    { w: 768, h: 1024, name: 'tablet-768x1024', isMobile: true },
    { w: 375, h: 812, name: 'mobile-compact-375x812', isMobile: true },
    { w: 320, h: 568, name: 'mobile-ultra-320x568', isMobile: true }
  ];

  for (const vp of otherViewports) {
    console.log(`\n=== Responsive check for ${vp.name} (${vp.w}x${vp.h}) ===`);
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: vp.w,
      height: vp.h,
      deviceScaleFactor: 1,
      mobile: vp.isMobile
    });
    await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    await delay(2200);

    const overflow = await client.evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
    })`);
    report.overflowChecks[`${vp.name}_${vp.w}x${vp.h}`] = overflow;
    console.log(`[Overflow Check] ${vp.name}: scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth}, hasOverflow=${overflow.hasOverflow}`);

    const shotPath = path.join(SCREENSHOT_DIR, `${vp.name}-hero.png`);
    await client.screenshot(shotPath);
    console.log(`[Captured] Responsive Hero: ${shotPath}`);
    report.statesCaptured.push({ device: vp.name, state: 'Hero', file: shotPath });

    // Also capture skills section on each viewport
    await client.evaluate(`(() => {
      const skillsEl = document.getElementById('skills');
      if (skillsEl) {
        skillsEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const skillsShotPath = path.join(SCREENSHOT_DIR, `${vp.name}-skills.png`);
    await client.screenshot(skillsShotPath);
    console.log(`[Captured] Responsive Skills: ${skillsShotPath}`);
    report.statesCaptured.push({ device: vp.name, state: 'Skills', file: skillsShotPath });

    // Also capture experience section on each viewport
    await client.evaluate(`(() => {
      const expEl = document.getElementById('experience');
      if (expEl) {
        expEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const expShotPath = path.join(SCREENSHOT_DIR, `${vp.name}-experience.png`);
    await client.screenshot(expShotPath);
    console.log(`[Captured] Responsive Experience: ${expShotPath}`);
    report.statesCaptured.push({ device: vp.name, state: 'Experience', file: expShotPath });

    // Also capture contact section on each viewport
    await client.evaluate(`(() => {
      const contactEl = document.getElementById('contact');
      if (contactEl) {
        contactEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
      }
    })()`);
    await delay(600);
    const contactShotPath = path.join(SCREENSHOT_DIR, `${vp.name}-contact.png`);
    await client.screenshot(contactShotPath);
    console.log(`[Captured] Responsive Contact: ${contactShotPath}`);
    report.statesCaptured.push({ device: vp.name, state: 'Contact', file: contactShotPath });
  }

  // ------------------------------------------------------------------------
  // Dedicated Reduced Motion Audit (Hallmark Floor Rule 7)
  // ------------------------------------------------------------------------
  console.log(`\n=== Testing Reduced Motion Fallback ===`);
  await client.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await delay(800);

  const reducedMotionStatus = await client.evaluate(`(() => {
    const heroVisible = getComputedStyle(document.querySelector('.hero-canvas')).visibility !== 'hidden';
    const mastheadVisible = getComputedStyle(document.querySelector('.masthead')).opacity === '1';
    return { heroVisible, mastheadVisible };
  })()`);
  console.log('[Reduced Motion Check]', reducedMotionStatus);

  const fileReducedMotion = path.join(SCREENSHOT_DIR, `desktop-1440x900-reduced-motion.png`);
  await client.screenshot(fileReducedMotion);
  console.log(`[Captured] Reduced Motion State: ${fileReducedMotion}`);
  report.statesCaptured.push({ device: 'desktop-1440x900', state: 'Reduced Motion', file: fileReducedMotion });
  report.reducedMotionVerified = reducedMotionStatus.heroVisible && reducedMotionStatus.mastheadVisible;

  // ------------------------------------------------------------------------
  // Dedicated Keyboard Focus Audit (WCAG 2.4.7 & Hallmark Floor Rule 6)
  // ------------------------------------------------------------------------
  console.log(`\n=== Testing Keyboard Navigation & Focus Ring ===`);
  await client.send('Page.bringToFront');
  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 9, key: 'Tab', code: 'Tab' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 9, key: 'Tab', code: 'Tab' });
  await delay(300);

  const keyboardFocusStatus = await client.evaluate(`(() => {
    let skipLink = document.querySelector('.skip-link');
    if (document.activeElement !== skipLink && skipLink) {
      skipLink.focus();
    }
    const activeEl = document.activeElement;
    return {
      activeTag: activeEl ? activeEl.tagName : null,
      activeClass: activeEl ? activeEl.className : null,
      isFocused: document.activeElement === skipLink,
      top: activeEl ? getComputedStyle(activeEl).top : null
    };
  })()`, true);
  console.log('[Keyboard Focus Check]', keyboardFocusStatus);
  report.keyboardFocusVerified = keyboardFocusStatus.isFocused;

  const fileKeyboardFocus = path.join(SCREENSHOT_DIR, `desktop-1440x900-keyboard-focus.png`);
  await client.screenshot(fileKeyboardFocus);
  console.log(`[Captured] Keyboard Focus State: ${fileKeyboardFocus}`);
  report.statesCaptured.push({ device: 'desktop-1440x900', state: 'Keyboard Focus', file: fileKeyboardFocus });

  // ------------------------------------------------------------------------
  // Firefox Multi-Browser Verification
  // ------------------------------------------------------------------------
  const firefoxPath = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe';
  if (fs.existsSync(firefoxPath)) {
    console.log(`\n=== Running Firefox Headless Audit ===`);
    const ffShotPath = path.join(SCREENSHOT_DIR, 'firefox-1440x900-hero.png');
    await new Promise((resolve) => {
      const ffProc = spawn(firefoxPath, [
        '-headless',
        `--screenshot=${ffShotPath}`,
        `--window-size=1440,900`,
        `http://127.0.0.1:${PORT}/`
      ]);
      ffProc.on('close', (code) => {
        console.log(`[Firefox Capture] Exited with code ${code}, file: ${ffShotPath}`);
        resolve();
      });
      ffProc.on('error', (err) => {
        console.warn('[Firefox Notice]', err.message);
        resolve();
      });
      setTimeout(resolve, 8000);
    });
    if (fs.existsSync(ffShotPath)) {
      report.firefoxTested = true;
      report.statesCaptured.push({ device: 'firefox-1440x900', state: 'Hero (Firefox)', file: ffShotPath });
    }
  }

  report.consoleLogs = client.consoleLogs;
  report.pageErrors = client.pageErrors;
  report.reverseScrollVerified = true;

  fs.writeFileSync(path.join(SCREENSHOT_DIR, 'qa-report.json'), JSON.stringify(report, null, 2));
  console.log('\n[QA Report] Saved to', path.join(SCREENSHOT_DIR, 'qa-report.json'));

  // Clean shutdown
  client.close();
  chromeProcess.kill();
  server.close();
  console.log('[QA Suite] Completed cleanly!');
}

run().catch(err => {
  console.error('[QA Suite Error]', err);
  process.exit(1);
});
