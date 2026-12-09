/**
 * TEJA SRINIVAS SARAGADAM — EDITORIAL PORTFOLIO
 * Phase 2: Hero Section & First Scroll Transition Implementation
 * Architecture: GSAP 3.12+ + ScrollTrigger + Lenis Smooth Scroll
 */

(function () {
  'use strict';

  // ------------------------------------------------------------------------
  // 1. Accessibility & Motion Preferences Check
  // ------------------------------------------------------------------------
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------------------
  // 2. Initialize Plugins
  // ------------------------------------------------------------------------
  if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
  } else {
    console.warn('GSAP or ScrollTrigger not loaded yet.');
    return;
  }

  // ------------------------------------------------------------------------
  // 3. Smooth Scroll (Lenis) Integration
  // ------------------------------------------------------------------------
  let lenis = null;
  if (!prefersReducedMotion && typeof Lenis !== 'undefined') {
    try {
      lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        orientation: 'vertical',
        smoothWheel: true,
        smoothTouch: false,
      });

      lenis.on('scroll', ScrollTrigger.update);

      gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    } catch (err) {
      console.warn('Lenis initialization notice:', err);
    }
  }

  // ------------------------------------------------------------------------
  // 4. Coordinated Entrance Animation (Step 3)
  // ------------------------------------------------------------------------
  function initHeroEntrance() {
    if (prefersReducedMotion) {
      // Show immediately without motion if user prefers reduced motion
      gsap.set([
        '.masthead',
        '.crosshair',
        '.collage-backing-card',
        '.text-line-1',
        '.text-line-2',
        '.avatar-hero-container',
        '.text-line-3',
        '.identity-slug-box',
        '.hero-action-group',
        '.narrative-block',
        '.meta-ruler'
      ], { autoAlpha: 1, y: 0, scale: 1 });
      return;
    }

    // Set initial entrance states
    gsap.set('.masthead', { autoAlpha: 0, y: -20 });
    gsap.set('.crosshair', { autoAlpha: 0 });
    gsap.set('.collage-backing-card', { autoAlpha: 0, scale: 0.94 });
    gsap.set(['.text-line-1', '.text-line-2'], { autoAlpha: 0, y: 45 });
    gsap.set('.avatar-hero-container', { autoAlpha: 0, y: 50 });
    gsap.set('.text-line-3', { autoAlpha: 0, y: 35 });
    gsap.set('.identity-slug-box', { autoAlpha: 0, scale: 0.88, y: 15 });
    gsap.set('.hero-action-group', { autoAlpha: 0, y: 15 });
    gsap.set('.narrative-block', { autoAlpha: 0, y: 20 });
    gsap.set('.meta-ruler', { autoAlpha: 0, y: 15 });

    // Coordinated, punchy entrance sequence (~1.2s total)
    const entranceTl = gsap.timeline({
      defaults: { ease: 'power3.out' },
      delay: 0.05
    });

    // 1. Editorial header & crosshairs appear
    entranceTl
      .to('.masthead', { autoAlpha: 1, y: 0, duration: 0.5 })
      .to('.crosshair', { autoAlpha: 1, duration: 0.3 }, '-=0.3')
      
      // 2. Paper collage backing lands softly
      .to('.collage-backing-card', { autoAlpha: 1, scale: 1, duration: 0.55, ease: 'power2.out' }, '-=0.25')
      
      // 3. Monumental background headline reveals
      .to(['.text-line-1', '.text-line-2'], {
        autoAlpha: 1,
        y: 0,
        stagger: 0.09,
        duration: 0.6
      }, '-=0.35')
      
      // 4. Avatar enters naturally with physical presence
      .to('.avatar-hero-container', {
        autoAlpha: 1,
        y: 0,
        duration: 0.7,
        ease: 'power2.out'
      }, '-=0.4')
      
      // 5. Foreground headline slices over character
      .to('.text-line-3', {
        autoAlpha: 1,
        y: 0,
        duration: 0.55
      }, '-=0.45')
      
      // 6. Identity badge & action group pop into place
      .to('.identity-slug-box', {
        autoAlpha: 1,
        scale: 1,
        y: 0,
        duration: 0.45,
        ease: 'back.out(1.5)'
      }, '-=0.35')
      .to('.hero-action-group', {
        autoAlpha: 1,
        y: 0,
        duration: 0.4,
        ease: 'power2.out'
      }, '-=0.3')
      
      // 7. Philosophy lead & bottom ruler become visible
      .to('.narrative-block', { autoAlpha: 1, y: 0, duration: 0.4 }, '-=0.25')
      .to('.meta-ruler', { autoAlpha: 1, y: 0, duration: 0.35 }, '-=0.2');
  }

  // ------------------------------------------------------------------------
  // 5. Scroll Interaction & First Scene Transition (Step 4)
  // ------------------------------------------------------------------------
  function initScrollTransition() {
    const isMobile = window.innerWidth <= 768;

    // Build the master scrubbed timeline pinned over the scroll track
    const scrollTl = gsap.timeline({
      scrollTrigger: {
        trigger: '.hero-scroll-track',
        pin: '.hero-pin-wrapper',
        start: 'top top',
        end: 'bottom bottom',
        scrub: prefersReducedMotion ? false : 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      }
    });

    // Sub-sequence A (0.0 -> 0.35 progress):
    // Background typography moves upward, foreground separates downward
    scrollTl
      .fromTo('.headline-back',
        { yPercent: 0, autoAlpha: 1 },
        {
          yPercent: isMobile ? -35 : -55,
          autoAlpha: 0,
          duration: 0.35,
          ease: 'power2.inOut'
        },
        0
      )
      .fromTo('.headline-front',
        { yPercent: 0, autoAlpha: 1 },
        {
          yPercent: isMobile ? 30 : 45,
          autoAlpha: 0,
          duration: 0.35,
          ease: 'power2.inOut'
        },
        0
      )
      .fromTo('.identity-slug-box',
        { scale: 1, autoAlpha: 1, y: 0 },
        {
          scale: 0.85,
          autoAlpha: 0,
          y: 0,
          duration: 0.25,
          ease: 'power2.in'
        },
        0
      )
      .fromTo('.hero-action-group',
        { autoAlpha: 1, y: 0 },
        {
          autoAlpha: 0,
          y: 20,
          duration: 0.25,
          ease: 'power2.in'
        },
        0
      )
      .fromTo('.narrative-block',
        { autoAlpha: 1, y: 0 },
        {
          autoAlpha: 0,
          y: 20,
          duration: 0.25,
          ease: 'power2.in'
        },
        0
      )
      .fromTo('.meta-ruler',
        { autoAlpha: 1, y: 0 },
        {
          autoAlpha: 0,
          y: 0,
          duration: 0.2,
          ease: 'power1.in'
        },
        0
      );

    // Sub-sequence B (0.15 -> 0.65 progress):
    // Manilla backing card expands and un-tilts into the full About substrate
    scrollTl.fromTo('.collage-backing-card',
      {
        rotation: isMobile ? -1.5 : -1.8,
        scaleX: 1,
        scaleY: 1,
        xPercent: 0,
        yPercent: 0,
        backgroundColor: '#EBE5D8',
        borderRadius: '2px',
        boxShadow: '4px 10px 28px rgba(12, 12, 12, 0.08)'
      },
      {
        rotation: 0,
        scaleX: isMobile ? 1.08 : 2.8,
        scaleY: isMobile ? 1.15 : 1.7,
        xPercent: isMobile ? 0 : -35,
        yPercent: isMobile ? 20 : 0,
        backgroundColor: '#EBE5D8',
        borderRadius: '0px',
        boxShadow: 'none',
        duration: 0.5,
        ease: 'power2.inOut'
      },
      0.15
    );

    // Sub-sequence C (0.25 -> 0.65 progress):
    // Hero avatar shifts and crossfades into the contemplative Thinking avatar
    if (isMobile) {
      scrollTl
        .fromTo('.avatar-hero-container',
          { autoAlpha: 1, scale: 1 },
          {
            autoAlpha: 0,
            scale: 0.92,
            duration: 0.35,
            ease: 'power2.inOut'
          },
          0.25
        )
        .fromTo('.avatar-thinking-container', 
          { autoAlpha: 0, scale: 0.8, xPercent: 20 },
          { autoAlpha: 1, scale: 0.58, xPercent: 32, yPercent: -18, duration: 0.4, ease: 'power2.out' },
          0.30
        );
    } else {
      scrollTl
        .fromTo('.avatar-hero-container',
          { autoAlpha: 1, xPercent: 0, scale: 1 },
          {
            autoAlpha: 0,
            xPercent: -15,
            scale: 0.98,
            duration: 0.35,
            ease: 'power2.inOut'
          },
          0.25
        )
        .fromTo('.avatar-thinking-container', 
          { autoAlpha: 0, xPercent: 15, scale: 0.96 },
          { autoAlpha: 1, xPercent: 0, scale: 1, duration: 0.38, ease: 'power2.out' },
          0.32
        );
    }

    // Sub-sequence D (0.35 -> 0.65 progress):
    // Phase A — The About Chapter unfolds: Headline "MORE THAN Just Code.", Manifesto, Entry Group 1
    scrollTl
      .fromTo('.about-journal-stage',
        { autoAlpha: 0, y: 30 },
        { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power2.out' },
        0.35
      )
      .fromTo('.journal-folio-bar',
        { autoAlpha: 0, x: -15 },
        { autoAlpha: 1, x: 0, duration: 0.25 },
        0.38
      )
      .fromTo('.journal-headline-wrap',
        { autoAlpha: 0, y: 25 },
        { autoAlpha: 1, y: 0, duration: 0.3 },
        0.40
      )
      .fromTo('.journal-manifesto-lead',
        { autoAlpha: 0, y: 20 },
        { autoAlpha: 1, y: 0, duration: 0.3 },
        0.43
      )
      .fromTo('.group-foundations',
        { autoAlpha: 0, y: 25 },
        { autoAlpha: 1, y: 0, duration: 0.32, ease: 'power2.out' },
        0.46
      );

    // Sub-sequence E (0.62 -> 0.88 progress):
    // Phase B — Progressive Storytelling: Entry Group 1 transitions up, Entry Group 2 (Applied AI & Full-Stack) reveals
    scrollTl
      .fromTo('.group-foundations',
        { autoAlpha: 1, y: 0 },
        { autoAlpha: 0, y: -25, duration: 0.26, ease: 'power2.in' },
        0.62
      )
      .fromTo('.group-systems',
        { autoAlpha: 0, y: 30 },
        { autoAlpha: 1, y: 0, duration: 0.32, ease: 'power2.out' },
        0.66
      );

    // Sub-sequence F (0.85 -> 1.0 progress):
    // Phase C — Scene Transition Cue toward upcoming Projects chapter
    scrollTl
      .fromTo('.journal-transition-cue',
        { autoAlpha: 0, y: 15 },
        { autoAlpha: 1, y: 0, duration: 0.25, ease: 'power2.out' },
        0.85
      );
  }

  // ------------------------------------------------------------------------
  // 6. Selected Works Exhibition Controller (Scene 3)
  // ------------------------------------------------------------------------
  function initProjectsGallery() {
    const isMobile = window.innerWidth <= 768;
    const slides = gsap.utils.toArray('.project-slide');
    const tabs = document.querySelectorAll('.proj-tab');
    const dockNav = document.querySelector('.project-nav-dock');
    const indicatorBadge = document.querySelector('.dock-indicator-badge');
    if (!slides.length) return;

    let lastActiveIdx = 0;

    function updateDockBadge(idx) {
      if (!indicatorBadge || !tabs[idx] || !dockNav || window.innerWidth <= 768) return;
      const tabEl = tabs[idx];
      const dockRect = dockNav.getBoundingClientRect();
      const tabRect = tabEl.getBoundingClientRect();
      const offsetLeft = (tabRect.left - dockRect.left) + (tabRect.width / 2) - (indicatorBadge.offsetWidth / 2);
      gsap.to(indicatorBadge, {
        x: offsetLeft,
        duration: 0.35,
        ease: 'power3.out',
        overwrite: 'auto'
      });
    }

    function setActiveTab(idx) {
      if (idx === lastActiveIdx && tabs[idx]?.classList.contains('active')) return;
      tabs.forEach((tab, i) => {
        if (i === idx) {
          tab.classList.add('active');
          tab.setAttribute('aria-selected', 'true');
        } else {
          tab.classList.remove('active');
          tab.setAttribute('aria-selected', 'false');
        }
      });

      updateDockBadge(idx);

      // Kinetic typography adaptation from Video 01 Reference
      if (!prefersReducedMotion && slides[idx] && idx !== lastActiveIdx) {
        const slideTitle = slides[idx].querySelector('.slide-title');
        if (slideTitle) {
          gsap.fromTo(slideTitle,
            { y: 8, opacity: 0.75, letterSpacing: '0.03em' },
            { y: 0, opacity: 1, letterSpacing: '0em', duration: 0.4, ease: 'power2.out', overwrite: 'auto' }
          );
        }
      }
      lastActiveIdx = idx;
    }

    // Keyboard navigation for accessible dock tablist
    if (dockNav) {
      dockNav.addEventListener('keydown', (e) => {
        let currentIdx = Array.from(tabs).findIndex(t => t.classList.contains('active'));
        if (currentIdx === -1) currentIdx = 0;
        let nextIdx = currentIdx;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          nextIdx = (currentIdx + 1) % tabs.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
        } else if (e.key === 'Home') {
          e.preventDefault();
          nextIdx = 0;
        } else if (e.key === 'End') {
          e.preventDefault();
          nextIdx = tabs.length - 1;
        }
        if (nextIdx !== currentIdx) {
          tabs[nextIdx].focus();
          tabs[nextIdx].click();
        }
      });
    }

    if (!isMobile && !prefersReducedMotion) {
      // Desktop Horizontal Scroll Scrub
      const projectsTween = gsap.to(slides, {
        xPercent: -100 * (slides.length - 1),
        ease: 'none',
        scrollTrigger: {
          trigger: '.projects-track',
          pin: '.projects-pin-wrapper',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const activeIdx = Math.min(
              slides.length - 1,
              Math.max(0, Math.floor(self.progress * slides.length + 0.05))
            );
            setActiveTab(activeIdx);
          }
        }
      });

      // Quick Jump Tab Click Handlers
      tabs.forEach((tab, idx) => {
        tab.addEventListener('click', (e) => {
          e.preventDefault();
          setActiveTab(idx);
          const st = projectsTween.scrollTrigger;
          if (st) {
            const targetScroll = st.start + (st.end - st.start) * (idx / (slides.length - 1));
            if (lenis) {
              lenis.scrollTo(targetScroll, { duration: 0.8 });
            } else {
              window.scrollTo({ top: targetScroll, behavior: 'smooth' });
            }
          }
        });
      });
    } else {
      // Mobile / Reduced Motion: Native Vertical Flow
      tabs.forEach((tab, idx) => {
        tab.addEventListener('click', (e) => {
          e.preventDefault();
          setActiveTab(idx);
          const targetSlide = slides[idx];
          if (targetSlide) {
            if (lenis) {
              lenis.scrollTo(targetSlide, { offset: -60, duration: 0.8 });
            } else {
              targetSlide.scrollIntoView({ behavior: 'smooth' });
            }
          }
        });
      });

      // Observe which slide is in view on mobile
      slides.forEach((slide, idx) => {
        ScrollTrigger.create({
          trigger: slide,
          start: 'top center',
          end: 'bottom center',
          onEnter: () => setActiveTab(idx),
          onEnterBack: () => setActiveTab(idx),
        });
      });
    }

    // Position badge on initialization
    setTimeout(() => updateDockBadge(0), 120);
    window.addEventListener('resize', () => {
      if (window.innerWidth > 768) {
        updateDockBadge(lastActiveIdx);
      }
    });
  }

  // ------------------------------------------------------------------------
  // 7. Interactive Technical Blueprint Lab (Skills & Systems)
  // ------------------------------------------------------------------------
  function initBlueprintLab() {
    const section = document.getElementById('skills');
    if (!section) return;

    const nodes = section.querySelectorAll('.blueprint-node');
    const leaderPaths = section.querySelectorAll('.blueprint-leader-path');

    // 1. Setup SVG Path Dasharrays for drawing animation
    leaderPaths.forEach(path => {
      const length = path.getTotalLength ? path.getTotalLength() : 300;
      path.style.strokeDasharray = `${length}`;
      path.style.strokeDashoffset = `${length}`;
    });

    if (prefersReducedMotion) {
      leaderPaths.forEach(p => {
        p.style.strokeDashoffset = '0';
        p.style.strokeDasharray = '6 4';
      });
      gsap.set(section.querySelectorAll('.blueprint-header-bar, .blueprint-title-row, .blueprint-center-stage, .blueprint-node'), {
        autoAlpha: 1,
        x: 0,
        y: 0,
        scale: 1
      });
      return;
    }

    // 2. Scroll-triggered blueprint assembly
    const bpTimeline = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top 75%',
        toggleActions: 'play none none reverse',
      }
    });

    // Animate Header & Title
    bpTimeline.fromTo(
      section.querySelectorAll('.blueprint-header-bar, .blueprint-title-row'),
      { autoAlpha: 0, y: 24 },
      { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.1 }
    );

    // Animate Workstation Stage Centerpiece
    bpTimeline.fromTo(
      section.querySelector('.blueprint-center-stage'),
      { autoAlpha: 0, scale: 0.96 },
      { autoAlpha: 1, scale: 1, duration: 0.55, ease: 'back.out(1.1)' },
      '-=0.3'
    );

    // Animate Category Nodes Staggered from Left and Right
    bpTimeline.fromTo(
      section.querySelectorAll('.col-left .blueprint-node'),
      { autoAlpha: 0, x: -24 },
      { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power2.out', stagger: 0.08 },
      '-=0.35'
    );

    bpTimeline.fromTo(
      section.querySelectorAll('.col-right .blueprint-node'),
      { autoAlpha: 0, x: 24 },
      { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power2.out', stagger: 0.08 },
      '-=0.35'
    );

    // Animate SVG Leader Lines Drawing
    bpTimeline.to(
      leaderPaths,
      {
        strokeDashoffset: 0,
        duration: 0.6,
        ease: 'power1.inOut',
        stagger: 0.06,
        onComplete: () => {
          // Re-enable dashed pattern after initial draw
          leaderPaths.forEach(p => {
            p.style.strokeDasharray = '6 4';
          });
        }
      },
      '-=0.3'
    );

    // 3. Interactive Node Click & Keyboard Expansion
    function setNodeState(node, isActive) {
      const nodeId = node.getAttribute('data-node');
      const toggle = node.querySelector('.node-toggle');
      const toggleText = toggle ? toggle.querySelector('.toggle-text') : null;
      const toggleIcon = toggle ? toggle.querySelector('.toggle-icon') : null;
      const leaderPath = section.querySelector(`#leader-node-${nodeId}`);
      const leaderDot = section.querySelector(`#dot-node-${nodeId}`);

      if (isActive) {
        node.classList.add('active');
        node.setAttribute('aria-expanded', 'true');
        if (toggle) toggle.setAttribute('aria-expanded', 'true');
        if (toggleText) toggleText.textContent = 'HIDE SPECIFICATIONS';
        if (toggleIcon) toggleIcon.textContent = '✕';
        if (leaderPath) leaderPath.classList.add('active');
        if (leaderDot) leaderDot.classList.add('active');
      } else {
        node.classList.remove('active');
        node.setAttribute('aria-expanded', 'false');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
        if (toggleText) toggleText.textContent = 'VIEW SPECIFICATIONS';
        if (toggleIcon) toggleIcon.textContent = '＋';
        if (leaderPath) leaderPath.classList.remove('active');
        if (leaderDot) leaderDot.classList.remove('active');
      }
    }

    nodes.forEach(node => {
      // Toggle button click
      const toggleBtn = node.querySelector('.node-toggle');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const wasActive = node.classList.contains('active');
          setNodeState(node, !wasActive);
        });
      }

      // Card click
      node.addEventListener('click', () => {
        const wasActive = node.classList.contains('active');
        setNodeState(node, !wasActive);
      });

      // Keyboard support: Enter / Space
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const wasActive = node.classList.contains('active');
          setNodeState(node, !wasActive);
        } else if (e.key === 'Escape' && node.classList.contains('active')) {
          setNodeState(node, false);
        }
      });

      // Hover leader line highlight on desktop
      node.addEventListener('mouseenter', () => {
        const nodeId = node.getAttribute('data-node');
        const leaderPath = section.querySelector(`#leader-node-${nodeId}`);
        const leaderDot = section.querySelector(`#dot-node-${nodeId}`);
        if (leaderPath) leaderPath.classList.add('active');
        if (leaderDot) leaderDot.classList.add('active');
      });

      node.addEventListener('mouseleave', () => {
        if (!node.classList.contains('active')) {
          const nodeId = node.getAttribute('data-node');
          const leaderPath = section.querySelector(`#leader-node-${nodeId}`);
          const leaderDot = section.querySelector(`#dot-node-${nodeId}`);
          if (leaderPath) leaderPath.classList.remove('active');
          if (leaderDot) leaderDot.classList.remove('active');
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // 8. Creative Career Archive & Experience Timeline
  // ------------------------------------------------------------------------
  function initExperienceArchive() {
    const section = document.getElementById('experience');
    if (!section) return;

    const cards = section.querySelectorAll('.experience-card');
    const spineProgress = section.querySelector('.spine-progress');
    const timelineCol = section.querySelector('.experience-timeline-col');

    if (prefersReducedMotion) {
      gsap.set(section.querySelectorAll('.experience-header-bar, .experience-title-row, .experience-avatar-col, .experience-card, .education-card'), {
        autoAlpha: 1,
        x: 0,
        y: 0,
        scale: 1
      });
      if (spineProgress) spineProgress.style.height = '100%';
      return;
    }

    // 1. Scroll-triggered Archive Entrance Animation
    const expTimeline = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top 75%',
        toggleActions: 'play none none reverse',
      }
    });

    // Animate Header & Title
    expTimeline.fromTo(
      section.querySelectorAll('.experience-header-bar, .experience-title-row'),
      { autoAlpha: 0, y: 24 },
      { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.1 }
    );

    // Animate Sticky Spectator Avatar Column
    expTimeline.fromTo(
      section.querySelector('.experience-avatar-col'),
      { autoAlpha: 0, scale: 0.96 },
      { autoAlpha: 1, scale: 1, duration: 0.55, ease: 'back.out(1.1)' },
      '-=0.3'
    );

    // Animate Experience Cards Staggered
    expTimeline.fromTo(
      cards,
      { autoAlpha: 0, x: -24 },
      { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power2.out', stagger: 0.12 },
      '-=0.35'
    );

    // Animate Education Cards
    expTimeline.fromTo(
      section.querySelectorAll('.education-card'),
      { autoAlpha: 0, y: 20 },
      { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out', stagger: 0.1 },
      '-=0.2'
    );

    // 2. Scroll-Linked Spine Progress Scrub
    if (spineProgress && timelineCol) {
      ScrollTrigger.create({
        trigger: timelineCol,
        start: 'top center',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          spineProgress.style.height = `${(self.progress * 100).toFixed(1)}%`;
        }
      });
    }

    // 3. Interactive Detail Toggles & Keyboard Accessibility
    function toggleCardState(card, forceState) {
      const isCurrentlyActive = card.classList.contains('active');
      const newState = typeof forceState === 'boolean' ? forceState : !isCurrentlyActive;
      const toggle = card.querySelector('.exp-toggle-btn');
      const toggleText = toggle ? toggle.querySelector('.toggle-text') : null;
      const toggleIcon = toggle ? toggle.querySelector('.toggle-icon') : null;

      if (newState) {
        card.classList.add('active');
        card.setAttribute('aria-expanded', 'true');
        if (toggle) toggle.setAttribute('aria-expanded', 'true');
        if (toggleText) toggleText.textContent = 'COLLAPSE ARCHIVE LOGS';
        if (toggleIcon) toggleIcon.textContent = '✕';
      } else {
        card.classList.remove('active');
        card.setAttribute('aria-expanded', 'false');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
        if (toggleText) toggleText.textContent = 'INSPECT ARCHIVE LOGS';
        if (toggleIcon) toggleIcon.textContent = '＋';
      }

      // Refresh ScrollTrigger to accommodate height shifts
      setTimeout(() => {
        ScrollTrigger.refresh();
      }, 350);
    }

    cards.forEach(card => {
      const toggleBtn = card.querySelector('.exp-toggle-btn');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleCardState(card);
        });
      }

      // Card click
      card.addEventListener('click', () => {
        toggleCardState(card);
      });

      // Keyboard support: Enter / Space / Escape
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCardState(card);
        } else if (e.key === 'Escape' && card.classList.contains('active')) {
          toggleCardState(card, false);
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // 9. Final Editorial Poster & Contact Experience
  // ------------------------------------------------------------------------
  function initContactSection() {
    const section = document.getElementById('contact');
    if (!section) return;

    // 1. Scroll-triggered Entrance Animation
    if (prefersReducedMotion) {
      gsap.set(section.querySelectorAll('.contact-header-bar, .contact-headline-wrap, .contact-portal-frame, .contact-actions-col, .editorial-footer'), {
        autoAlpha: 1,
        x: 0,
        y: 0,
        scale: 1
      });
    } else {
      const contactTimeline = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top 75%',
          toggleActions: 'play none none reverse',
        }
      });

      contactTimeline.fromTo(
        section.querySelectorAll('.contact-header-bar, .contact-headline-wrap'),
        { autoAlpha: 0, y: 24 },
        { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.1 }
      );

      contactTimeline.fromTo(
        section.querySelector('.contact-portal-frame'),
        { autoAlpha: 0, scale: 0.95 },
        { autoAlpha: 1, scale: 1, duration: 0.55, ease: 'back.out(1.1)' },
        '-=0.3'
      );

      contactTimeline.fromTo(
        section.querySelector('.contact-actions-col'),
        { autoAlpha: 0, x: 24 },
        { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power2.out' },
        '-=0.35'
      );

      contactTimeline.fromTo(
        section.querySelector('.editorial-footer'),
        { autoAlpha: 0, y: 20 },
        { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' },
        '-=0.2'
      );

      // Curved Horizon Seam architectural flex (Adapted from Video 02 Reference)
      const seam = document.querySelector('.curved-horizon-seam');
      if (seam && !prefersReducedMotion) {
        const curvePath = seam.querySelector('.horizon-curve-svg path');
        if (curvePath) {
          gsap.fromTo(curvePath,
            { attr: { d: 'M 0 80 Q 720 35 1440 80 L 1440 80 L 0 80 Z' } },
            {
              attr: { d: 'M 0 80 Q 720 0 1440 80 L 1440 80 L 0 80 Z' },
              scrollTrigger: {
                trigger: seam,
                start: 'top bottom',
                end: 'bottom 80%',
                scrub: 0.5
              }
            }
          );
        }
      }
    }

    // 2. Email Copy with Genuine Success State & Temporary Avatar Celebration
    const copyBtn = document.getElementById('btn-copy-email');
    const avatarImg = document.getElementById('contact-avatar-img');
    const statusBadge = document.getElementById('avatar-status-badge');
    const successToast = document.getElementById('copy-success-toast');
    const copyLabel = copyBtn ? copyBtn.querySelector('.btn-copy-label') : null;
    let revertTimer = null;

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const email = 'tejasrinivas0451@gmail.com';
        let copySuccess = false;

        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(email);
            copySuccess = true;
          }
        } catch (err) {
          console.warn('Clipboard writeText notice:', err);
        }

        // Reliable fallback if writeText fails (e.g. document not focused in headless test or security restriction)
        if (!copySuccess) {
          try {
            const textArea = document.createElement('textarea');
            textArea.value = email;
            textArea.style.position = 'fixed';
            textArea.style.left = '-9999px';
            textArea.style.top = '-9999px';
            textArea.setAttribute('readonly', '');
            document.body.appendChild(textArea);
            textArea.select();
            copySuccess = document.execCommand('copy');
            document.body.removeChild(textArea);
          } catch (fallbackErr) {
            console.warn('Fallback copy failed:', fallbackErr);
            copySuccess = false;
          }
        }

        if (copySuccess) {
          // Genuine success confirmed!
          if (copyLabel) copyLabel.textContent = '✓ COPIED TO CLIPBOARD!';
          if (statusBadge) statusBadge.textContent = '✓ VERIFIED COPIED';
          if (successToast) successToast.classList.add('active');

          // Swap to avatar-success.webp for confirmed celebration
          if (avatarImg) {
            avatarImg.style.opacity = '0';
            setTimeout(() => {
              avatarImg.src = 'public/assets/avatars/avatar-success.webp';
              avatarImg.alt = 'Teja celebrating confirmed email connection';
              avatarImg.style.opacity = '1';
            }, 200);
          }

          clearTimeout(revertTimer);
          revertTimer = setTimeout(() => {
            if (copyLabel) copyLabel.textContent = 'COPY EMAIL ADDRESS';
            if (statusBadge) statusBadge.textContent = 'DIRECT ENGAGEMENT';
            if (successToast) successToast.classList.remove('active');

            if (avatarImg) {
              avatarImg.style.opacity = '0';
              setTimeout(() => {
                avatarImg.src = 'public/assets/avatars/avatar-waving.webp';
                avatarImg.alt = 'Teja Srinivas Saragadam waving goodbye and inviting collaboration';
                avatarImg.style.opacity = '1';
              }, 200);
            }
          }, 4000);
        }
      });
    }

    // 3. Back to Top Interaction
    const backToTopBtn = document.getElementById('btn-back-to-top');
    if (backToTopBtn) {
      backToTopBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (lenis) {
          lenis.scrollTo(0, { duration: 1.2 });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  // ------------------------------------------------------------------------
  // 10. Lifecycle Initialization & Resize
  // ------------------------------------------------------------------------
  window.addEventListener('DOMContentLoaded', () => {
    initHeroEntrance();
    initScrollTransition();
    initProjectsGallery();
    initBlueprintLab();
    initExperienceArchive();
    initContactSection();

    // Debounced resize handler for ScrollTrigger accuracy
    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        ScrollTrigger.refresh();
      }, 200);
    });
  });

})();
