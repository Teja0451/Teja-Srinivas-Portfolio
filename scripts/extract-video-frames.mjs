import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 4188;
const DEBUG_PORT = 9223;

const VIDEOS = [
  {
    id: 'video-01',
    title: 'Screen Recording 2026-11-24 160348.mp4 (Kinetic Typography & Selection)',
    urlPath: '/video-01.mp4',
    filePath: 'C:/Users/TEJA/.gemini/antigravity/brain/bf78e4b5-f2ce-4b2f-bb66-9e4d059f663e/.user_uploaded/media_1795517765424_95742c5d.mp4',
    interval: 0.5
  },
  {
    id: 'video-02',
    title: 'Screen Recording 2026-11-24 160658.mp4 (Minimal Transition Experience)',
    urlPath: '/video-02.mp4',
    filePath: 'C:/Users/TEJA/.gemini/antigravity/brain/bf78e4b5-f2ce-4b2f-bb66-9e4d059f663e/.user_uploaded/media_1795517765518_ccb2b52f.mp4',
    interval: 0.8
  },
  {
    id: 'video-03',
    title: 'Screen Recording 2026-11-24 161403.mp4 (Scroll-Based Footer Reveal)',
    urlPath: '/video-03.mp4',
    filePath: 'C:/Users/TEJA/.gemini/antigravity/brain/bf78e4b5-f2ce-4b2f-bb66-9e4d059f663e/.user_uploaded/media_1795517765432_883503ee.mp4',
    interval: 0.5
  },
  {
    id: 'video-04',
    title: 'Screen Recording 2026-11-24 161510.mp4 (Minimal Animated Background)',
    urlPath: '/video-04.mp4',
    filePath: 'C:/Users/TEJA/.gemini/antigravity/brain/bf78e4b5-f2ce-4b2f-bb66-9e4d059f663e/.user_uploaded/media_1795517765424_7c7d48dc.mp4',
    interval: 0.4
  }
];

const FRAMES_DIR = path.join(path.resolve(__dirname, '..'), 'video-audit-frames');
if (!fs.existsSync(FRAMES_DIR)) {
  fs.mkdirSync(FRAMES_DIR, { recursive: true });
}

// 1. Static Server supporting Range Requests for video streaming
const server = http.createServer((req, res) => {
  const reqUrl = req.url.split('?')[0];

  if (reqUrl === '/extract.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html>
<head><title>Video Extractor</title></head>
<body style="margin:0; background:#000;">
  <video id="v" muted playsinline style="display:none;"></video>
  <canvas id="c"></canvas>
  <script>
    const v = document.getElementById('v');
    const c = document.getElementById('c');
    const ctx = c.getContext('2d');

    window.loadVideo = (src) => {
      return new Promise((resolve, reject) => {
        v.src = src;
        v.onloadedmetadata = () => {
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          resolve({
            duration: v.duration,
            videoWidth: v.videoWidth,
            videoHeight: v.videoHeight
          });
        };
        v.onerror = (e) => reject(e);
      });
    };

    window.captureFrame = (time) => {
      return new Promise((resolve, reject) => {
        const onSeeked = () => {
          v.removeEventListener('seeked', onSeeked);
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const dataUrl = c.toDataURL('image/jpeg', 0.85);
          resolve(dataUrl);
        };
        v.addEventListener('seeked', onSeeked);
        v.currentTime = Math.min(time, v.duration - 0.05);
      });
    };
  </script>
</body>
</html>`);
    return;
  }

  const matched = VIDEOS.find(v => v.urlPath === reqUrl);
  if (!matched || !fs.existsSync(matched.filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  const filePath = matched.filePath;
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const partialstart = parts[0];
    const partialend = parts[1];

    const start = parseInt(partialstart, 10);
    const end = partialend ? parseInt(partialend, 10) : total - 1;
    const chunksize = (end - start) + 1;

    const file = fs.createReadStream(filePath, { start, end });
    res.writeHead(206, {
      'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': 'video/mp4'
    });
    file.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': 'video/mp4'
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

class SimpleCDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = err => reject(err);
      this.ws.onmessage = evt => {
        const msg = JSON.parse(evt.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const { resolve, reject } = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) reject(msg.error);
          else resolve(msg.result);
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

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : null;
  }
}

async function run() {
  await new Promise(resolve => server.listen(PORT, resolve));
  console.log(`[Video Server] Listening on http://127.0.0.1:${PORT}`);

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const userDataDir = path.join(path.resolve(__dirname, '..'), '.chrome-video-profile');
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  const chromeArgs = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank'
  ];

  console.log('[Chrome] Launching headless browser for video frame extraction...');
  const chromeProcess = spawn(chromePath, chromeArgs);

  let wsUrl = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 400));
    try {
      const resp = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await resp.json();
      let pageTarget = targets.find(t => t.type === 'page');
      if (!pageTarget) {
        const newResp = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new`);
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

  const cdp = new SimpleCDP(wsUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  console.log('[CDP] Navigating to extractor page...');
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/extract.html` });
  await new Promise(r => setTimeout(r, 1000));

  const allMetadata = [];

  for (const video of VIDEOS) {
    console.log(`\n========================================`);
    console.log(`Extracting: ${video.id} — ${video.title}`);
    console.log(`========================================`);

    const videoOutDir = path.join(FRAMES_DIR, video.id);
    if (!fs.existsSync(videoOutDir)) {
      fs.mkdirSync(videoOutDir, { recursive: true });
    }

    const info = await cdp.evaluate(`window.loadVideo("${video.urlPath}")`);
    console.log(`[Video Info] Duration: ${info.duration.toFixed(2)}s, Dimensions: ${info.videoWidth}x${info.videoHeight}`);

    const timestamps = [];
    for (let t = 0; t <= info.duration; t += video.interval) {
      timestamps.push(parseFloat(t.toFixed(2)));
    }
    if (timestamps[timestamps.length - 1] < info.duration - 0.1) {
      timestamps.push(parseFloat((info.duration - 0.05).toFixed(2)));
    }

    console.log(`[Extracting] Capturing ${timestamps.length} sample frames at ~${video.interval}s intervals...`);
    const frames = [];

    for (let i = 0; i < timestamps.length; i++) {
      const t = timestamps[i];
      const dataUrl = await cdp.evaluate(`window.captureFrame(${t})`);
      const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      const frameFileName = `frame-${String(i + 1).padStart(3, '0')}-${t.toFixed(2)}s.jpg`;
      const framePath = path.join(videoOutDir, frameFileName);
      fs.writeFileSync(framePath, Buffer.from(base64Data, 'base64'));

      frames.push({
        index: i + 1,
        timestamp: t,
        fileName: frameFileName,
        filePath: framePath
      });
      process.stdout.write(`.`);
    }
    console.log(` Done! (${frames.length} frames saved)`);

    allMetadata.push({
      id: video.id,
      title: video.title,
      duration: info.duration,
      videoWidth: info.videoWidth,
      videoHeight: info.videoHeight,
      frameCount: frames.length,
      frames
    });
  }

  const metaPath = path.join(FRAMES_DIR, 'video-metadata.json');
  fs.writeFileSync(metaPath, JSON.stringify(allMetadata, null, 2));
  console.log(`\n[Summary] Metadata saved to: ${metaPath}`);

  // Cleanup
  chromeProcess.kill();
  server.close();
  console.log('[Complete] Extraction finished cleanly.');
  process.exit(0);
}

run().catch(err => {
  console.error('[Error]', err);
  process.exit(1);
});
