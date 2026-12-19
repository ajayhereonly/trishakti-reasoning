/* ==========================================================================
   TRISHAKTI REASONING — Main App Orchestrator
   Flow:
   1. Big Trishakti Reasoning Intro Animation (once per tab; skipped on refresh)
   2. Simple Student Login: Name + Language (English / Hindi / Bilingual)
      -> Immediately translates the ENTIRE website to the chosen language!
   3. Reasoning Hub Dashboard (#dashboardView) — REASONING heading & Chapters
   4. Active Chapter Host (#chapterView) — Chapter 1: Series (and future chapters)
   ========================================================================== */

(function () {
  'use strict';

  let activeChapterId = null;
  let initialRouteResolved = false;

  function $(id) {
    return document.getElementById(id);
  }

  function tr(en, hi, sep = ' / ') {
    return window.TrishaktiLang ? window.TrishaktiLang.tr(en, hi, sep) : en;
  }

  function curLang() {
    return window.TrishaktiLang ? window.TrishaktiLang.get() : 'bilingual';
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function currentUid() {
    const u = window.TrishaktiAuth.getUser();
    return u ? u.uid : 'guest';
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
  // GLOBAL LANGUAGE SYNC (LOGIN + DASHBOARD + CHAPTERS)
  // =========================================================================
  function syncGlobalLanguageUI() {
    const lang = curLang();

    // Update page title
    document.title = tr(
      'Trishakti Reasoning | Practice Portal',
      'त्रिशक्ति रीजनिंग | प्रैक्टिस पोर्टल',
      ' | '
    );

    // Login Hero Panel
    $('authReplayIntroBtn').textContent = tr('↻ Replay Intro', '↻ इंट्रो देखें', ' / ');
    $('authHeroBadge').textContent = tr('Student Practice Portal', 'त्रिशक्ति रीजनिंग • स्टूडेंट पोर्टल', ' • ');
    $('authHeroTitle').innerHTML = lang === 'en'
      ? 'Smart practice for every chapter, <span class="text-amber-300">in one portal.</span>'
      : lang === 'hi'
        ? 'हर अध्याय की स्मार्ट प्रैक्टिस, <span class="text-amber-300">एक ही पोर्टल पर।</span>'
        : 'Smart practice for every chapter, <span class="text-amber-300">एक ही पोर्टल पर।</span>';
    $('authHeroDesc').textContent = tr(
      'Classroom questions and extra practice sets — step-by-step solutions, live streaks, and auto-saved progress in your browser.',
      'क्लासरूम प्रश्न और एक्स्ट्रा प्रैक्टिस सेट्स — आसान चरण-दर-चरण हल, लाइव स्ट्रीक और ब्राउज़र में ऑटो-सेव प्रोग्रेस।',
      ' '
    );
    $('authHeroStat1').textContent = tr('Solved Qs in Ch 01', 'अध्याय 01 में हल प्रश्न', ' • ');
    $('authHeroStat2').textContent = tr('Eng • Hindi • Bilingual', 'अंग्रेज़ी • हिंदी • द्विभाषी', ' • ');
    $('authHeroStat3').textContent = tr('Progress saved locally', 'प्रोग्रेस ऑटो-सेव', ' • ');
    $('authHeroFooter').textContent = tr(
      'Logic • Speed • Accuracy — Trishakti Reasoning',
      'तर्क • गति • सटीकता — त्रिशक्ति रीजनिंग',
      ' | '
    );

    // Login Form Card
    $('authHeading').textContent = tr('Welcome, Student!', 'स्वागत है, विद्यार्थी!');
    $('authSubheading').textContent = tr(
      'Enter your name and choose your preferred language to start.',
      'शुरू करने के लिए अपना नाम लिखें और भाषा चुनें।'
    );
    $('lblAuthName').textContent = tr('Your Name', 'आपका नाम');
    $('authFullName').placeholder = tr('e.g. Rahul Sharma', 'जैसे: राहुल शर्मा');
    $('lblAuthLang').textContent = tr('Choose Language', 'भाषा चुनें');
    $('lblAuthLangHint').textContent = tr(
      'The entire website will switch to your selected language immediately.',
      'पूरी वेबसाइट तुरंत आपकी चुनी हुई भाषा में बदल जाएगी।'
    );
    $('authSubmitBtn').textContent = tr('Start Learning →', 'पढ़ाई शुरू करें →');
    $('lblAuthCacheNote').textContent = tr(
      'Your name, language, and practice progress stay saved in this browser.',
      'आपका नाम, भाषा और प्रोग्रेस इस ब्राउज़र में अपने आप सेव रहती है।'
    );

    // Highlight active language card on Login page
    document.querySelectorAll('.auth-lang-card').forEach(btn => {
      const active = btn.dataset.pickLang === lang;
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
      btn.className = `auth-lang-card flex flex-col items-center justify-center gap-1 p-3 rounded-2xl border-2 transition focus-ring ${
        active
          ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-subtle ring-2 ring-blue-200'
          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-slate-50'
      }`;
    });

    // Dashboard Header & Toggle
    $('dashBrandSub').textContent = tr('Student Practice Portal', 'त्रिशक्ति रीजनिंग • स्टूडेंट पोर्टल', ' • ');
    $('lblDashLivePill').textContent = tr('Live', 'लाइव', '');
    $('lblDashReplay').textContent = tr('Intro', 'इंट्रो', '');
    $('dashLogoutBtn').textContent = tr('Logout', 'बाहर जाएँ', '');
    $('lblDashMobileLang').textContent = tr('🌐 Language', '🌐 भाषा');
    $('dashUserMode').textContent = tr('Student', 'विद्यार्थी', '');

    // Live Students Section labels
    $('lblLiveSectionTitle').textContent = tr('Live Students', 'लाइव स्टूडेंट्स');
    $('lblLiveSectionSub').textContent = tr(
      'See who is practicing right now and how long they have been active.',
      'देखें अभी कौन-कौन प्रैक्टिस कर रहा है और कितनी देर से ऑनलाइन है।'
    );

    document.querySelectorAll('.dash-lang-btn').forEach(btn => {
      const active = btn.dataset.dashLang === lang;
      btn.className = `dash-lang-btn ${btn.closest('.md\\:hidden') ? 'px-2.5' : 'px-2'} py-1 rounded-md text-[11px] font-bold transition ${
        active ? 'bg-blue-600 text-white shadow-subtle' : 'text-slate-600 hover:text-slate-900'
      }`;
    });

    // Dashboard Banner & Headings
    $('lblDashHello').textContent = tr('Welcome,', 'नमस्ते,');
    $('lblDashMainHeading').textContent = tr('Reasoning', 'रीजनिंग', ' • ');
    $('lblDashBannerSub').textContent = tr(
      'Choose any active chapter below and start practicing topic by topic.',
      'नीचे दिए गए अध्यायों में से कोई भी सक्रिय चैप्टर चुनें और टॉपिक-वार प्रैक्टिस शुरू करें।'
    );
    $('lblDashStatSolved').textContent = tr('Solved', 'हल');
    $('lblDashStatAcc').textContent = tr('Accuracy', 'सटीकता');
    $('lblDashStatStreak').textContent = tr('Best Streak', 'बेस्ट स्ट्रीक');
    $('lblDashChaptersTitle').textContent = tr('Chapters', 'अध्याय');
    $('lblDashChaptersSub').textContent = tr(
      'Click an active chapter card to open it — more chapters coming soon.',
      'चैप्टर खोलने के लिए कार्ड के बटन पर क्लिक करें — नए अध्याय जल्द जुड़ेंगे।'
    );
    $('dashFooter').textContent = tr(
      'Trishakti Reasoning • Chapter-wise Reasoning Practice Platform',
      'त्रिशक्ति रीजनिंग • अध्याय-वार रीजनिंग अभ्यास पोर्टल',
      ' • '
    );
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
    syncGlobalLanguageUI();
    $('authView').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showDashboardScreen(updateHash = true, isRestore = false) {
    unmountActiveChapter();
    hideAllScreens();
    syncGlobalLanguageUI();
    $('dashboardView').classList.remove('hidden');
    renderDashboard();
    if (window.TrishaktiLive) {
      window.TrishaktiLive.setActivity('chapters', 'Browsing Chapters', null);
      renderLiveStudents(window.TrishaktiLive.getOnlineStudents());
    }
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
      showGlobalToast(
        tr(
          `Chapter ${ch ? '0' + ch.number + ': ' + ch.titleEn : ''} is coming soon!`,
          `अध्याय ${ch ? '0' + ch.number + ': ' + ch.titleHi : ''} जल्द आ रहा है!`
        ),
        'warn'
      );
      return;
    }
    const mod = window[ch.mountModule];
    if (!mod || typeof mod.mount !== 'function') {
      showGlobalToast(tr('Could not load chapter. Please refresh.', 'यह चैप्टर लोड नहीं हो सका। कृपया पेज रीफ्रेश करें।'), 'error');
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
  // LOGIN FORM LOGIC (ONLY NAME + LANGUAGE)
  // =========================================================================
  function setAuthAlert(message) {
    const box = $('authAlert');
    if (!message) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.classList.remove('hidden');
    box.textContent = message;
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    setAuthAlert('');

    const nameVal = $('authFullName').value.trim();
    if (!nameVal) {
      setAuthAlert(tr('Please enter your name to continue.', 'कृपया आगे बढ़ने के लिए अपना नाम लिखें।'));
      $('authFullName').focus();
      return;
    }

    try {
      const user = window.TrishaktiAuth.loginWithName(nameVal, curLang());
      if (window.TrishaktiLive) window.TrishaktiLive.onLogin(user);
      showGlobalToast(tr(`Welcome, ${user.displayName}! 🎉`, `स्वागत है, ${user.displayName}! 🎉`), 'success');
      showDashboardScreen(true, false);
    } catch (err) {
      setAuthAlert(err.message);
    }
  }

  function renderLiveStudents(onlineList) {
    const countEl = $('dashLiveCount');
    const badgeEl = $('liveSectionBadge');
    const listEl = $('liveStudentsList');
    if (!countEl || !badgeEl || !listEl) return;

    const rows = Array.isArray(onlineList) ? onlineList : [];
    const me = window.TrishaktiAuth.getUser();
    const myUid = me ? me.uid : null;

    // Ensure current logged-in student always shows in Live count even before first cloud roundtrip
    let displayRows = [...rows];
    if (me && !displayRows.some(r => r.student_id === myUid)) {
      displayRows.unshift({
        student_id: myUid,
        student_name: me.displayName,
        current_activity: activeChapterId ? 'Chapter 01: Series' : 'Browsing Chapters',
        session_time_sec: window.TrishaktiLive ? window.TrishaktiLive.getMySessionSec() : 0,
        total_solved: 0,
        best_streak: 0,
        is_online: true
      });
    }

    countEl.textContent = String(displayRows.length);
    badgeEl.textContent = tr(`${displayRows.length} Live Now`, `${displayRows.length} अभी लाइव`);

    if (displayRows.length === 0) {
      listEl.innerHTML = `
        <div class="text-center py-6 text-xs sm:text-sm text-slate-500">
          ${esc(tr('No students are live right now.', 'अभी कोई विद्यार्थी लाइव नहीं है।'))}
        </div>
      `;
      return;
    }

    listEl.innerHTML = displayRows.map(row => {
      const isMe = Boolean(myUid && row.student_id === myUid);
      const name = row.student_name || 'Student';
      const initial = String(name).trim().charAt(0).toUpperCase() || 'S';
      const sec = window.TrishaktiLive ? window.TrishaktiLive.getEstimatedSessionSec(row) : (Number(row.session_time_sec) || 0);
      const durText = window.TrishaktiLive ? window.TrishaktiLive.formatDuration(sec) : `${sec}s`;
      const solved = Number(row.total_solved) || 0;
      const streak = Number(row.best_streak) || 0;

      return `
        <div class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border ${isMe ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50/80 border-slate-200'}">
          <div class="flex items-center gap-3 min-w-0">
            <div class="relative shrink-0">
              <div class="w-10 h-10 rounded-full ${isMe ? 'bg-emerald-600' : 'bg-blue-600'} text-white font-extrabold text-sm flex items-center justify-center">
                ${esc(initial)}
              </div>
              <span class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white" aria-hidden="true"></span>
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-extrabold text-slate-900 text-sm truncate">${esc(name)}</span>
                ${isMe ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">${esc(tr('You', 'आप'))}</span>` : ''}
                <span class="text-[10px] font-bold text-emerald-700">● ${esc(tr('Live', 'लाइव'))}</span>
              </div>
              <div class="text-xs text-slate-600 truncate">${esc(row.current_activity || tr('Browsing Chapters', 'अध्याय देख रहे हैं'))}</div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0 text-xs">
            ${solved > 0 ? `<span class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 tabular-nums">✓ ${solved}${streak > 0 ? ` • 🔥${streak}` : ''}</span>` : ''}
            <span class="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-extrabold text-blue-800 tabular-nums">
              ⏱ ${esc(durText)}
            </span>
          </div>
        </div>
      `;
    }).join('');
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

    renderDashboardStatsOnly();

    const chapters = window.TrishaktiChapters.list;
    const activeCount = window.TrishaktiChapters.getActiveCount();
    $('dashChaptersCountPill').textContent = tr(
      `${activeCount} Active • ${chapters.length} Total`,
      `${activeCount} सक्रिय • कुल ${chapters.length}`
    );

    const grid = $('chaptersGrid');
    grid.innerHTML = '';

    chapters.forEach(ch => {
      const chNum = String(ch.number).padStart(2, '0');
      const card = document.createElement('article');
      const title = tr(ch.titleEn, ch.titleHi, ' • ');
      const desc = tr(ch.descriptionEn, ch.descriptionHi, ' — ');

      if (ch.status === 'active') {
        const sum = window.TrishaktiStorage.getChapterSummary(ch);
        const btnText = sum.hasActiveSession
          ? tr(`Continue Chapter ${chNum}`, `अध्याय ${chNum} जारी रखें`)
          : tr(`Open Chapter ${chNum} — ${ch.titleEn}`, `अध्याय ${chNum} खोलें — ${ch.titleHi}`);
        const progText = sum.totalSolved > 0
          ? tr(`${sum.totalSolved} Solved • ${sum.accuracy}% Accuracy`, `${sum.totalSolved} हल • ${sum.accuracy}% सटीकता`)
          : tr('Not started yet — start now!', 'अभी शुरू नहीं किया — अभी शुरू करें!');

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
                      ${esc(tr(`Chapter ${chNum}`, `अध्याय ${chNum}`))}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                      ● ${esc(tr('Available', 'उपलब्ध'))}
                    </span>
                    ${sum.hasActiveSession ? `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900">▶ ${esc(tr('Resume Ready', 'जारी रखें'))}</span>` : ''}
                  </div>
                  <h3 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight truncate">${esc(title)}</h3>
                  <div class="text-xs font-bold text-blue-700">${esc(tr(ch.subtitleEn, ch.subtitleHi, ' • '))}</div>
                </div>
              </div>
            </div>

            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
              ${esc(desc)}
            </p>

            <div class="flex flex-wrap gap-2 text-[11px] font-bold">
              <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">${ch.totalQuestions} ${esc(tr('Questions', 'प्रश्न'))}</span>
              <span class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">${ch.classroomQuestions} ${esc(tr('Classroom', 'क्लासरूम'))} + ${ch.extraQuestions} ${esc(tr('Extra', 'एक्स्ट्रा'))}</span>
              <span class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700">${ch.sectionsCount} ${esc(tr('Sections', 'सेक्शन'))}</span>
            </div>

            <div class="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">${esc(tr('Your Progress', 'आपकी प्रोग्रेस'))}</div>
                <div class="font-extrabold text-slate-900 mt-0.5">${esc(progText)}</div>
              </div>
              <div class="text-right shrink-0">
                <div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">${esc(tr('Saved Sets', 'सेव्ड सेट्स'))}</div>
                <div class="font-extrabold text-blue-700 mt-0.5">${sum.savedSetsCount}</div>
              </div>
            </div>
          </div>

          <button type="button" data-open-chapter="${esc(ch.id)}" class="w-full py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-extrabold shadow-subtle transition flex items-center justify-center gap-2 focus-ring">
            <span>${esc(btnText)}</span>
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
                      ${esc(tr(`Chapter ${chNum}`, `अध्याय ${chNum}`))}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                      🔒 ${esc(tr('Coming Soon', 'जल्द आ रहा है'))}
                    </span>
                  </div>
                  <h3 class="text-xl sm:text-2xl font-black text-slate-700 leading-tight truncate">${esc(title)}</h3>
                  <div class="text-xs font-bold text-slate-500">${esc(tr(ch.subtitleEn, ch.subtitleHi, ' • '))}</div>
                </div>
              </div>
            </div>

            <p class="text-xs sm:text-sm text-slate-500 leading-relaxed">
              ${esc(desc)}
            </p>
          </div>

          <button type="button" data-locked-chapter="${esc(title)}" aria-disabled="true" class="w-full py-3.5 px-5 rounded-2xl bg-slate-200/80 hover:bg-slate-200 text-slate-600 text-sm font-bold transition flex items-center justify-center gap-2 cursor-not-allowed">
            <span>🔒 ${esc(tr('Coming Soon', 'जल्द आ रहा है'))}</span>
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
    $('authForm').addEventListener('submit', handleLoginSubmit);

    // Clicking a language option on the Login page translates everything LIVE!
    $('authLangGroup').addEventListener('click', e => {
      const btn = e.target.closest('[data-pick-lang]');
      if (!btn) return;
      const chosen = btn.dataset.pickLang;
      setAuthAlert('');
      window.TrishaktiLang.set(chosen);
      window.TrishaktiAuth.updateUserLanguage(chosen);
      syncGlobalLanguageUI();
    });

    // Global language toggle in Dashboard header (desktop & mobile)
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-dash-lang]');
      if (!btn) return;
      const chosen = btn.dataset.dashLang;
      window.TrishaktiLang.set(chosen);
      window.TrishaktiAuth.updateUserLanguage(chosen);
      syncGlobalLanguageUI();
      if (!$('dashboardView').classList.contains('hidden')) {
        renderDashboard();
      }
      const msgMap = {
        en: 'Website language changed to English',
        hi: 'पूरी वेबसाइट की भाषा हिंदी चुनी गई',
        bilingual: 'Language: Bilingual (English + हिंदी)'
      };
      showGlobalToast(msgMap[chosen], 'info');
    });

    $('authReplayIntroBtn').addEventListener('click', () => {
      window.TrishaktiIntro.play(() => {});
    });

    $('dashReplayIntroBtn').addEventListener('click', () => {
      window.TrishaktiIntro.play(() => {});
    });

    $('dashLivePill').addEventListener('click', () => {
      const sec = $('liveStudentsSection');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('dashLogoutBtn').addEventListener('click', async () => {
      const prevUid = currentUid();
      unmountActiveChapter();
      if (window.TrishaktiLive) {
        await window.TrishaktiLive.onLogout();
      }
      window.TrishaktiStorage.clearLastRoute(prevUid);
      window.TrishaktiAuth.logout();
      try {
        history.replaceState({}, '', window.location.pathname + window.location.search);
      } catch (e) {
        window.location.hash = '';
      }
      $('authFullName').value = '';
      setAuthAlert('');
      showAuthScreen();
      showGlobalToast(tr('You have logged out.', 'आप सफलतापूर्वक बाहर आ गए हैं।'), 'info');
    });

    $('chaptersGrid').addEventListener('click', e => {
      const openBtn = e.target.closest('[data-open-chapter]');
      if (openBtn) {
        openChapter(openBtn.dataset.openChapter, true, false);
        return;
      }
      const lockedBtn = e.target.closest('[data-locked-chapter]');
      if (lockedBtn) {
        showGlobalToast(
          tr(`${lockedBtn.dataset.lockedChapter} — Coming soon! 🔜`, `${lockedBtn.dataset.lockedChapter} — जल्द आ रहा है! 🔜`),
          'warn'
        );
      }
    });

    // Save dashboard scroll position on refresh / app switch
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
  // BOOT SEQUENCE
  // =========================================================================
  window.addEventListener('DOMContentLoaded', () => {
    window.TrishaktiIntro.bindControls();
    bindEvents();
    syncGlobalLanguageUI();

    let introDone = false;
    let pendingUser = null;

    if (window.TrishaktiLive) {
      window.TrishaktiLive.init();
      window.TrishaktiLive.subscribeLive(online => {
        if (!$('dashboardView').classList.contains('hidden')) {
          renderLiveStudents(online);
        }
      });
    }

    function resolveInitialRoute(isRestore) {
      if (!introDone || initialRouteResolved) return;
      initialRouteResolved = true;
      if (pendingUser) {
        if (window.TrishaktiLive) window.TrishaktiLive.onLogin(pendingUser);
        handleAuthenticatedEntry(isRestore);
      } else {
        showAuthScreen();
      }
    }

    window.TrishaktiAuth.startAuthListener(user => {
      pendingUser = user;
    });

    if (window.TrishaktiStorage.hasSeenIntroThisTab()) {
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
