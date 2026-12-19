/* ==========================================================================
   TRISHAKTI REASONING — Big Intro Animation Controller
   ========================================================================== */

(function () {
  'use strict';

  const DURATION_MS = 3800;
  let rafId = null;
  let progressTimer = null;
  let finishTimer = null;
  let resizeHandler = null;
  let isPlaying = false;
  let currentCallback = null;

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function startParticles(canvas) {
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();

    const count = Math.min(54, Math.floor((canvas.width * canvas.height) / 26000));
    const palette = [
      'rgba(251, 191, 36, ',
      'rgba(251, 146, 60, ',
      'rgba(96, 165, 250, ',
      'rgba(255, 255, 255, '
    ];

    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 2.2 + 0.6,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(Math.random() * 0.7 + 0.25),
      alpha: Math.random() * 0.6 + 0.2,
      color: palette[Math.floor(Math.random() * palette.length)]
    }));

    function frame() {
      if (!isPlaying) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        if (p.x < -10) p.x = canvas.width + 10;
        if (p.x > canvas.width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color + p.alpha + ')';
        ctx.fill();
      }
      rafId = window.requestAnimationFrame(frame);
    }

    resizeHandler = resize;
    window.addEventListener('resize', resizeHandler);
    rafId = window.requestAnimationFrame(frame);
  }

  function clearTimers() {
    if (resizeHandler) {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler = null;
    }
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (progressTimer) {
      window.clearInterval(progressTimer);
      progressTimer = null;
    }
    if (finishTimer) {
      window.clearTimeout(finishTimer);
      finishTimer = null;
    }
  }

  function replayCssAnimations(overlay) {
    // Re-insert inner stage markup animations cleanly on replay
    const animatedEls = overlay.querySelectorAll(
      '.intro-aura, .intro-ring, .intro-emblem-wrap, .crest-path, .crest-ring, .crest-core, .intro-title-main, .intro-title-sub, .intro-divider, .intro-tagline, .intro-pillars, .intro-progress-wrap'
    );
    animatedEls.forEach(el => {
      el.style.animation = 'none';
      // Force reflow
      void el.offsetWidth;
      el.style.animation = '';
    });
  }

  function finishIntro() {
    if (!isPlaying) return;
    isPlaying = false;
    clearTimers();

    const overlay = document.getElementById('introOverlay');
    const bar = document.getElementById('introProgressBar');
    if (bar) bar.style.width = '100%';

    if (overlay) {
      overlay.classList.add('intro-exit');
      overlay.setAttribute('aria-hidden', 'true');
      window.setTimeout(() => {
        overlay.classList.add('hidden');
        overlay.classList.remove('intro-exit');
        document.body.classList.remove('overflow-hidden');
        if (typeof currentCallback === 'function') {
          const cb = currentCallback;
          currentCallback = null;
          cb();
        }
      }, 680);
    } else if (typeof currentCallback === 'function') {
      const cb = currentCallback;
      currentCallback = null;
      cb();
    }
  }

  function play(onComplete) {
    const overlay = document.getElementById('introOverlay');
    if (!overlay) {
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    clearTimers();
    currentCallback = onComplete || null;
    isPlaying = true;

    overlay.classList.remove('hidden', 'intro-exit');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('overflow-hidden');

    replayCssAnimations(overlay);

    const canvas = document.getElementById('introParticles');
    startParticles(canvas);

    const bar = document.getElementById('introProgressBar');
    if (bar) bar.style.width = '0%';

    const total = prefersReducedMotion() ? 900 : DURATION_MS;
    const startTime = Date.now();

    progressTimer = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / total) * 100));
      if (bar) bar.style.width = pct + '%';
      if (pct >= 100) {
        window.clearInterval(progressTimer);
        progressTimer = null;
      }
    }, 50);

    finishTimer = window.setTimeout(finishIntro, total);
  }

  function skip() {
    finishIntro();
  }

  function bindControls() {
    const skipBtn = document.getElementById('introSkipBtn');
    if (skipBtn) {
      skipBtn.addEventListener('click', skip);
    }
    document.addEventListener('keydown', e => {
      if (isPlaying && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) {
        skip();
      }
    });
  }

  window.TrishaktiIntro = {
    play,
    skip,
    bindControls,
    isPlaying: () => isPlaying
  };
})();
