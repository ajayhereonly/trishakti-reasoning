/* ==========================================================================
   TRISHAKTI REASONING — Main App Orchestrator (Offline / No Firebase)
   Flow:
   1. Big Trishakti Reasoning Intro Animation (#introOverlay)
   2. Student Login / Create Account / Quick Entry View (#authView)
   3. Reasoning Hub Dashboard (#dashboardView) — REASONING heading & Chapters
   4. Active Chapter Host (#chapterView) — Chapter 1: Series (and future chapters)
   ========================================================================== */

(function () {
  'use strict';

  let authMode = 'signin'; // 'signin' | 'signup'
  let activeChapterId = null;
  let initialRouteResolved = false;

  function $(id) {
    return document.getElementById(id);
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showGlobalToast(message, type = 'info') {
    const container = $('globalToastContainer');
    if (!container) return;
    const node = document.createElement('div');
    const styles = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      info: 'bg-slate-900 text-white',
      warn: 'bg-amber-500 text-slate-950'
    };
    node.className = `px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold animate-pop ${styles[type] || styles.info}`;
    node.textContent = message;
    container.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity 0.25s';
      window.setTimeout(() => node.remove(), 260);
    }, 2600);
  }

  // =========================================================================
  // SCREEN VISIBILITY
  // =========================================================================
  function hideAllScreens() {
    $('authView').classList.add('hidden');
    $('dashboardView').classList.add('hidden');
    $('chapterView').classList.add('hidden');
  }

  function showAuthScreen() {
    unmountActiveChapter();
    hideAllScreens();
    $('authView').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function currentUid() {
    const u = window.TrishaktiAuth.getUser();
    return u ? u.uid : 'guest';
  }

  function showDashboardScreen(updateHash = true, isRestore = false) {
    unmountActiveChapter();
    hideAllScreens();
    $('dashboardView').classList.remove('hidden');
    renderDashboard();
    window.TrishaktiStorage.saveLastRoute(currentUid(), 'chapters');
    if (updateHash && window.location.hash !== '#chapters') {
      try {
        history.pushState({ view: 'chapters' }, '', '#chapters');
      } catch (e) {
        window.location.hash = 'chapters';
      }
    }
    if (isRestore) {
      window.TrishaktiStorage.restoreScrollSoon(window.TrishaktiStorage.getScrollPos(currentUid(), 'dashboard'));
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function openChapter(chapterId, updateHash = true, isRestore = false) {
    const ch = window.TrishaktiChapters.getById(chapterId);
    if (!ch || ch.status !== 'active' || !ch.mountModule) {
      showGlobalToast(`Chapter ${ch ? '0' + ch.number + ': ' + ch.title : ''} जल्द आ रहा है! अभी इस पर काम नहीं हुआ है।`, 'warn');
      return;
    }
    const mod = window[ch.mountModule];
    if (!mod || typeof mod.mount !== 'function') {
      showGlobalToast('यह चैप्टर लोड नहीं हो सका। कृपया पेज रीफ्रेश करें।', 'error');
      return;
    }

    hideAllScreens();
    $('chapterView').classList.remove('hidden');
    activeChapterId = ch.id;
    window.TrishaktiStorage.saveLastRoute(currentUid(), `chapter/${ch.id}`);

    if (updateHash && window.location.hash !== `#chapter/${ch.id}`) {
      try {
        history.pushState({ view: 'chapter', chapterId: ch.id }, '', `#chapter/${ch.id}`);
      } catch (e) {
        window.location.hash = `chapter/${ch.id}`;
      }
    }

    mod.mount($('chapterMount'), {
      user: window.TrishaktiAuth.getUser(),
      isRestore,
      onExitToChapters: () => showDashboardScreen(true, false),
      onProgressChange: () => renderDashboardStatsOnly()
    });
    if (!isRestore) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function unmountActiveChapter() {
    if (!activeChapterId) return;
    const ch = window.TrishaktiChapters.getById(activeChapterId);
    if (ch && ch.mountModule && window[ch.mountModule] && typeof window[ch.mountModule].unmount === 'function') {
      window[ch.mountModule].unmount();
    }
    activeChapterId = null;
  }

  // =========================================================================
  // AUTH SCREEN LOGIC (LOCAL)
  // =========================================================================
  function setAuthAlert(message, type = 'error') {
    const box = $('authAlert');
    if (!message) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.classList.remove('hidden');
    const cls = type === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : 'bg-rose-50 border-rose-200 text-rose-800';
    box.className = `rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${cls}`;
    box.textContent = message;
  }

  function setAuthMode(mode) {
    authMode = mode;
    setAuthAlert('');

    const tabIn = $('tabSignInBtn');
    const tabUp = $('tabSignUpBtn');
    const activeCls = ['bg-white', 'text-blue-700', 'shadow-subtle'];
    const inactiveCls = ['text-slate-600', 'hover:text-slate-900'];

    tabIn.classList.remove(...activeCls, ...inactiveCls);
    tabUp.classList.remove(...activeCls, ...inactiveCls);

    if (mode === 'signup') {
      tabUp.classList.add(...activeCls);
      tabIn.classList.add(...inactiveCls);
      tabUp.setAttribute('aria-selected', 'true');
      tabIn.setAttribute('aria-selected', 'false');

      $('authHeading').textContent = 'Create Student Account';
      $('authSubheading').textContent = 'नया लोकल अकाउंट बनाएँ और अपनी प्रोग्रेस सेव रखें';
      $('authNameField').classList.remove('hidden');
      $('authConfirmPasswordField').classList.remove('hidden');
      $('authPassword').setAttribute('autocomplete', 'new-password');
      $('authSubmitBtn').textContent = 'Create Account →';
    } else {
      tabIn.classList.add(...activeCls);
      tabUp.classList.add(...inactiveCls);
      tabIn.setAttribute('aria-selected', 'true');
      tabUp.setAttribute('aria-selected', 'false');

      $('authHeading').textContent = 'Student Sign In';
      $('authSubheading').textContent = 'अपने Trishakti Reasoning अकाउंट में लॉगिन करें';
      $('authNameField').classList.add('hidden');
      $('authConfirmPasswordField').classList.add('hidden');
      $('authPassword').setAttribute('autocomplete', 'current-password');
      $('authSubmitBtn').textContent = 'Sign In →';
    }
  }

  function setAuthBusy(busy, label) {
    const btn = $('authSubmitBtn');
    btn.disabled = busy;
    if (label) btn.textContent = label;
    else btn.textContent = authMode === 'signup' ? 'Create Account →' : 'Sign In →';
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthAlert('');

    const identifier = $('authEmail').value.trim();
    const password = $('authPassword').value;
    const fullName = $('authFullName').value.trim();
    const confirmPassword = $('authConfirmPassword').value;

    if (!identifier) {
      setAuthAlert('कृपया अपना ईमेल या यूज़रनेम दर्ज करें।');
      return;
    }

    if (!password || password.length < 4) {
      setAuthAlert('पासवर्ड कम से कम 4 अक्षरों का होना चाहिए।');
      return;
    }

    if (authMode === 'signup') {
      if (!fullName) {
        setAuthAlert('कृपया अपना पूरा नाम लिखें।');
        return;
      }
      if (password !== confirmPassword) {
        setAuthAlert('दोनों पासवर्ड एक जैसे (matching) नहीं हैं।');
        return;
      }
      setAuthBusy(true, 'Creating account...');
      try {
        const user = await window.TrishaktiAuth.signUp(fullName, identifier, password);
        showGlobalToast(`स्वागत है, ${user.displayName}! 🎉`, 'success');
        handleAuthenticatedEntry();
      } catch (err) {
        setAuthAlert(err.message);
      } finally {
        setAuthBusy(false);
      }
    } else {
      setAuthBusy(true, 'Signing in...');
      try {
        const user = await window.TrishaktiAuth.signIn(identifier, password);
        showGlobalToast(`स्वागत है, ${user.displayName}!`, 'success');
        handleAuthenticatedEntry();
      } catch (err) {
        setAuthAlert(err.message);
      } finally {
        setAuthBusy(false);
      }
    }
  }

  function handleAuthenticatedEntry(isRestore = false) {
    const uid = currentUid();
    const hash = window.location.hash || '';
    let route = '';

    if (hash.startsWith('#chapter/')) {
      route = hash.slice(1).trim();
    } else if (hash === '#chapters') {
      route = 'chapters';
    } else {
      route = window.TrishaktiStorage.getLastRoute(uid) || 'chapters';
    }

    if (route.startsWith('chapter/')) {
      const slug = route.replace('chapter/', '').trim();
      const ch = window.TrishaktiChapters.getById(slug);
      if (ch && ch.status === 'active') {
        openChapter(ch.id, !hash.startsWith('#chapter/'), isRestore);
        return;
      }
    }
    showDashboardScreen(hash !== '#chapters', isRestore);
  }

  // =========================================================================
  // DASHBOARD RENDERING
  // =========================================================================
  function renderDashboardStatsOnly() {
    const chapters = window.TrishaktiChapters.list;
    let totalSolved = 0;
    let totalCorrect = 0;
    let bestStreak = 0;

    chapters.forEach(ch => {
      if (ch.status !== 'active') return;
      const sum = window.TrishaktiStorage.getChapterSummary(ch);
      totalSolved += sum.totalSolved;
      totalCorrect += sum.totalCorrect;
      if (sum.bestStreak > bestStreak) bestStreak = sum.bestStreak;
    });

    const acc = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
    $('dashStatSolved').textContent = String(totalSolved);
    $('dashStatAccuracy').textContent = `${acc}%`;
    $('dashStatStreak').textContent = String(bestStreak);
  }

  function renderDashboard() {
    const user = window.TrishaktiAuth.getUser();
    const displayName = user ? user.displayName : 'Student';
    const initial = displayName.trim().charAt(0).toUpperCase() || 'S';

    $('dashGreetingName').textContent = displayName;
    $('dashUserName').textContent = displayName;
    $('dashUserAvatar').textContent = initial;
    $('dashUserMode').textContent = user && user.email ? user.email : 'Student Account';

    renderDashboardStatsOnly();

    const chapters = window.TrishaktiChapters.list;
    const activeCount = window.TrishaktiChapters.getActiveCount();
    $('dashChaptersCountPill').textContent = `${activeCount} Active • ${chapters.length} Total`;

    const grid = $('chaptersGrid');
    grid.innerHTML = '';

    chapters.forEach(ch => {
      const chNum = String(ch.number).padStart(2, '0');
      const card = document.createElement('article');

      if (ch.status === 'active') {
        const sum = window.TrishaktiStorage.getChapterSummary(ch);
        card.className = 'chapter-card chapter-card--active bg-white rounded-3xl border border-blue-200 p-5 sm:p-6 shadow-subtle flex flex-col justify-between gap-5';
        card.innerHTML = `
          <div class="space-y-4">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3.5 min-w-0">
                <div class="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-2xl shadow-sm shrink-0">
                  ${esc(ch.icon)}
                </div>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5 mb-1">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-blue-100 text-blue-800">
                      Chapter ${chNum}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                      ● Available
                    </span>
                    ${sum.hasActiveSession ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900">▶ Resume Ready</span>' : ''}
                  </div>
                  <h3 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight truncate">${esc(ch.title)}</h3>
                  <div class="text-xs font-bold text-blue-700">${esc(ch.hiTitle)}</div>
                </div>
              </div>
            </div>

            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
              ${esc(ch.description)}
            </p>

            <div class="flex flex-wrap gap-2 text-[11px] font-bold">
              <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">${ch.totalQuestions} Questions</span>
              <span class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">${ch.classroomQuestions} Classroom + ${ch.extraQuestions} Extra</span>
              <span class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700">${ch.sectionsCount} Sections</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800">Eng • Hindi • Bilingual</span>
            </div>

            <div class="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Your Progress</div>
                <div class="font-extrabold text-slate-900 mt-0.5">
                  ${sum.totalSolved > 0 ? `${sum.totalSolved} Solved • ${sum.accuracy}% Accuracy` : 'Not started yet — शुरू करें!'}
                </div>
              </div>
              <div class="text-right shrink-0">
                <div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Saved Sets</div>
                <div class="font-extrabold text-blue-700 mt-0.5">${sum.savedSetsCount}</div>
              </div>
            </div>
          </div>

          <button type="button" data-open-chapter="${esc(ch.id)}" class="w-full py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-extrabold shadow-subtle transition flex items-center justify-center gap-2 focus-ring">
            <span>${sum.hasActiveSession ? 'Continue Chapter ' + chNum : 'Open Chapter ' + chNum + ' — ' + ch.title}</span>
            <span>→</span>
          </button>
        `;
      } else {
        card.className = 'chapter-card chapter-card--locked rounded-3xl border border-dashed border-slate-300 p-5 sm:p-6 flex flex-col justify-between gap-5 opacity-90';
        card.innerHTML = `
          <div class="space-y-4">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3.5 min-w-0">
                <div class="w-14 h-14 rounded-2xl bg-slate-200 text-slate-500 flex items-center justify-center text-2xl shrink-0">
                  ${esc(ch.icon)}
                </div>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5 mb-1">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-slate-200 text-slate-600">
                      Chapter ${chNum}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                      🔒 Coming Soon
                    </span>
                  </div>
                  <h3 class="text-xl sm:text-2xl font-black text-slate-700 leading-tight truncate">${esc(ch.title)}</h3>
                  <div class="text-xs font-bold text-slate-500">${esc(ch.hiTitle)}</div>
                </div>
              </div>
            </div>

            <p class="text-xs sm:text-sm text-slate-500 leading-relaxed">
              ${esc(ch.description)}
            </p>
          </div>

          <button type="button" data-locked-chapter="${esc(ch.title)}" aria-disabled="true" class="w-full py-3.5 px-5 rounded-2xl bg-slate-200/80 hover:bg-slate-200 text-slate-600 text-sm font-bold transition flex items-center justify-center gap-2 cursor-not-allowed">
            <span>🔒 जल्द आ रहा है (Coming Soon)</span>
          </button>
        `;
      }

      grid.appendChild(card);
    });
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  function bindEvents() {
    $('tabSignInBtn').addEventListener('click', () => setAuthMode('signin'));
    $('tabSignUpBtn').addEventListener('click', () => setAuthMode('signup'));
    $('authForm').addEventListener('submit', handleAuthSubmit);

    $('togglePasswordBtn').addEventListener('click', () => {
      const inp = $('authPassword');
      const isPwd = inp.type === 'password';
      inp.type = isPwd ? 'text' : 'password';
      $('togglePasswordBtn').textContent = isPwd ? 'Hide' : 'Show';
    });

    const handleQuickEnter = () => {
      const nameVal = $('quickNameInput').value.trim();
      const user = window.TrishaktiAuth.quickLogin(nameVal || 'Student');
      showGlobalToast(`स्वागत है, ${user.displayName}!`, 'success');
      handleAuthenticatedEntry();
    };
    $('quickEntryBtn').addEventListener('click', handleQuickEnter);
    $('quickNameInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') handleQuickEnter();
    });

    $('authReplayIntroBtn').addEventListener('click', () => {
      window.TrishaktiIntro.play(() => {});
    });

    $('dashReplayIntroBtn').addEventListener('click', () => {
      window.TrishaktiIntro.play(() => {});
    });

    $('dashLogoutBtn').addEventListener('click', () => {
      const prevUid = currentUid();
      unmountActiveChapter();
      window.TrishaktiStorage.clearLastRoute(prevUid);
      window.TrishaktiAuth.logout();
      try {
        history.replaceState({}, '', window.location.pathname + window.location.search);
      } catch (e) {
        window.location.hash = '';
      }
      setAuthMode('signin');
      showAuthScreen();
      showGlobalToast('आप सफलतापूर्वक Logout हो गए हैं।', 'info');
    });

    $('chaptersGrid').addEventListener('click', e => {
      const openBtn = e.target.closest('[data-open-chapter]');
      if (openBtn) {
        openChapter(openBtn.dataset.openChapter, true);
        return;
      }
      const lockedBtn = e.target.closest('[data-locked-chapter]');
      if (lockedBtn) {
        showGlobalToast(`${lockedBtn.dataset.lockedChapter} — जल्द आ रहा है! 🔜`, 'warn');
      }
    });

    // Flush dashboard scroll position before refresh / app switch
    const persistDashScroll = () => {
      if (!activeChapterId && !$('dashboardView').classList.contains('hidden')) {
        window.TrishaktiStorage.saveScrollPos(currentUid(), 'dashboard', window.scrollY || window.pageYOffset || 0);
      }
    };
    window.addEventListener('beforeunload', persistDashScroll);
    window.addEventListener('pagehide', persistDashScroll);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') persistDashScroll();
    });

    // Browser Back/Forward support
    window.addEventListener('popstate', () => {
      const user = window.TrishaktiAuth.getUser();
      if (!user) {
        showAuthScreen();
        return;
      }
      const hash = window.location.hash || '';
      if (hash.startsWith('#chapter/')) {
        openChapter(hash.replace('#chapter/', '').trim(), false, false);
      } else {
        showDashboardScreen(false, false);
      }
    });
  }

  // =========================================================================
  // BOOT SEQUENCE:
  // - First visit in a browser tab -> Big Trishakti Reasoning Intro Animation
  // - Refresh (F5) in same tab    -> Skip intro instantly & restore exact page!
  // =========================================================================
  window.addEventListener('DOMContentLoaded', () => {
    window.TrishaktiIntro.bindControls();
    bindEvents();

    let introDone = false;
    let pendingUser = null;

    function resolveInitialRoute(isRestore) {
      if (!introDone || initialRouteResolved) return;
      initialRouteResolved = true;
      if (pendingUser) {
        handleAuthenticatedEntry(isRestore);
      } else {
        showAuthScreen();
      }
    }

    window.TrishaktiAuth.startAuthListener(user => {
      pendingUser = user;
    });

    if (window.TrishaktiStorage.hasSeenIntroThisTab()) {
      // Refresh in same tab: stay instantly on exact page without intro flash!
      introDone = true;
      resolveInitialRoute(true);
    } else {
      window.TrishaktiStorage.markIntroSeenThisTab();
      window.TrishaktiIntro.play(() => {
        introDone = true;
        resolveInitialRoute(true);
      });
    }
  });
})();
