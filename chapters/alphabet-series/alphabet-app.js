/* ==========================================================================
   CHAPTER 2: ALPHABET SERIES — 2D Horizontal Step-by-Step Class Module
   Mounts the exact interactive 2D Alphabetical Series board (Q.1, Q.2, Q.4
   + Left→Left Minus Demo) inside an isolated same-origin iframe so zero CSS
   collisions occur with the Trishakti Reasoning portal shell.
   ========================================================================== */

(function () {
  'use strict';

  let mountEl = null;
  let currentUser = null;
  let onExitCallback = null;
  let cleanupFns = [];
  let unsubLive = null;

  function tr(en, hi, sep = ' / ') {
    return window.TrishaktiLang ? window.TrishaktiLang.tr(en, hi, sep) : en;
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function el(id) {
    return mountEl ? mountEl.querySelector('#' + id) : null;
  }

  function listen(target, event, handler) {
    if (!target) return;
    target.addEventListener(event, handler);
    cleanupFns.push(() => target.removeEventListener(event, handler));
  }

  function renderLiveUi(onlineRows) {
    const countEl = el('alphaLiveCount');
    const modal = el('alphaLiveModal');
    const listEl = el('alphaLiveModalList');
    const titleEl = el('lblAlphaLiveModalTitle');
    const rows = Array.isArray(onlineRows) ? onlineRows : [];
    const me = currentUser;
    const myUid = me ? me.uid : null;

    let display = [...rows];
    if (me && !display.some(r => r.student_id === myUid)) {
      display.unshift({
        student_id: myUid,
        student_name: me.displayName,
        current_activity: 'Ch 02: Alphabet Series (2D Board)',
        session_time_sec: window.TrishaktiLive ? window.TrishaktiLive.getMySessionSec() : 0,
        is_online: true
      });
    }

    if (countEl) countEl.textContent = String(display.length);
    if (titleEl) titleEl.textContent = tr(`Live Students (${display.length})`, `लाइव स्टूडेंट्स (${display.length})`);
    if (listEl && modal && !modal.classList.contains('hidden')) {
      listEl.innerHTML = display.map(row => {
        const isMe = Boolean(myUid && row.student_id === myUid);
        const sec = window.TrishaktiLive ? window.TrishaktiLive.getEstimatedSessionSec(row) : (Number(row.session_time_sec) || 0);
        const dur = window.TrishaktiLive ? window.TrishaktiLive.formatDuration(sec) : `${sec}s`;
        return `
          <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border ${isMe ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span class="font-bold text-slate-900 text-sm truncate">${esc(row.student_name || 'Student')}</span>
                ${isMe ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">${esc(tr('You', 'आप'))}</span>` : ''}
              </div>
              <div class="text-[11px] text-slate-600 truncate">${esc(row.current_activity || '')}</div>
            </div>
            <span class="px-2 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-extrabold tabular-nums shrink-0">⏱ ${esc(dur)}</span>
          </div>
        `;
      }).join('');
    }
  }

  function mount(container, options = {}) {
    unmount();
    mountEl = container;
    currentUser = options.user || null;
    onExitCallback = options.onExitToChapters || null;

    mountEl.innerHTML = `
      <div class="min-h-screen flex flex-col bg-white">
        <!-- Sticky Compact Trishakti Header -->
        <header class="sticky top-0 z-30 bg-white/95 modal-backdrop border-b border-slate-200 shrink-0">
          <div class="max-w-6xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <button id="alphaBackChaptersBtn" type="button" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 focus-ring" aria-label="Back to Reasoning Chapters">
                ← <span class="hidden sm:inline">${esc(tr('Chapters', 'अध्याय'))}</span>
              </button>
              <div class="w-8 h-8 rounded-lg bg-black text-white flex items-center justify-center font-extrabold text-xs shadow-sm shrink-0">
                AZ
              </div>
              <div class="leading-tight truncate">
                <div class="font-bold text-slate-900 text-sm sm:text-base truncate">${esc(tr('Alphabet Series • Ch 02', 'वर्णमाला श्रृंखला • Ch 02'))}</div>
                <div class="text-[11px] text-slate-500 hidden sm:block">${esc(tr('Theory 1–5 & 9 Practice Questions (2D Board)', 'थ्योरी 1–5 व 9 अभ्यास प्रश्न (2D बोर्ड)'))}</div>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <button id="alphaLivePill" type="button" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums transition" title="Live Students">
                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span id="alphaLiveCount">1</span>
              </button>
              <a href="chapters/alphabet-series/index.html" target="_blank" rel="noopener" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold hidden sm:inline-flex items-center gap-1" title="Open Fullscreen">
                ↗ ${esc(tr('Fullscreen', 'फुलस्क्रीन'))}
              </a>
            </div>
          </div>
        </header>

        <!-- Live Students Quick Modal -->
        <div id="alphaLiveModal" role="dialog" aria-modal="true" class="fixed inset-0 z-50 bg-slate-900/50 modal-backdrop hidden items-center justify-center p-4">
          <div class="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl border border-slate-200 animate-pop space-y-3 max-h-[82vh] flex flex-col">
            <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <h3 id="lblAlphaLiveModalTitle" class="text-base font-extrabold text-slate-900"></h3>
              </div>
              <button id="alphaLiveModalCloseBtn" type="button" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">✕</button>
            </div>
            <div id="alphaLiveModalList" class="overflow-y-auto space-y-2 pr-1"></div>
          </div>
        </div>

        <!-- Isolated 2D Alphabetical Series Frame -->
        <iframe
          id="alphaSeriesFrame"
          src="chapters/alphabet-series/index.html"
          title="Alphabetical Series — 2D Horizontal Step-by-Step"
          class="w-full flex-1 border-0 block bg-white"
          style="min-height: calc(100vh - 56px);"
        ></iframe>
      </div>
    `;

    listen(el('alphaBackChaptersBtn'), 'click', () => {
      if (typeof onExitCallback === 'function') onExitCallback();
    });

    listen(el('alphaLivePill'), 'click', () => {
      const m = el('alphaLiveModal');
      if (!m) return;
      m.classList.remove('hidden');
      m.classList.add('flex');
      if (window.TrishaktiLive) renderLiveUi(window.TrishaktiLive.getOnlineStudents());
    });

    listen(el('alphaLiveModalCloseBtn'), 'click', () => {
      const m = el('alphaLiveModal');
      if (!m) return;
      m.classList.add('hidden');
      m.classList.remove('flex');
    });

    listen(el('alphaLiveModal'), 'click', e => {
      if (e.target === el('alphaLiveModal')) {
        el('alphaLiveModal').classList.add('hidden');
        el('alphaLiveModal').classList.remove('flex');
      }
    });

    if (window.TrishaktiLive) {
      window.TrishaktiLive.setActivity('alphabet-series', 'Ch 02: Alphabet Series (2D Board)', 'alphabet');
      unsubLive = window.TrishaktiLive.subscribeLive(online => renderLiveUi(online));
    }
  }

  function unmount() {
    cleanupFns.forEach(fn => {
      try { fn(); } catch (e) {}
    });
    cleanupFns = [];
    if (typeof unsubLive === 'function') {
      unsubLive();
      unsubLive = null;
    }
    if (mountEl) {
      mountEl.innerHTML = '';
    }
    mountEl = null;
  }

  window.AlphabetSeriesChapter = {
    mount,
    unmount
  };
})();
