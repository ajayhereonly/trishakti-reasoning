/* ==========================================================================
   CHAPTER 1: SERIES — Complete Number Series Practice Hub Module
   Supports full dynamic language modes: English | Hindi | Bilingual
   Pure localStorage per-user persistence (no Firebase dependency).
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_PREFIX = 'ns_practice_hub_v2';

  let mountEl = null;
  let currentUser = null;
  let onExitCallback = null;
  let onProgressCallback = null;

  let appState = {
    filters: { source: 'all', level: 'all', mode: 'mcq', lang: 'bilingual' },
    stats: { totalSolved: 0, totalCorrect: 0, currentStreak: 0, bestStreak: 0 },
    activeSession: null,
    savedSets: [],
    lastView: 'home',
    activeReviewSetId: null,
    scrollPositions: {},
    updatedAt: 0
  };

  let currentView = 'home';
  let activeReviewSetId = null;
  let pendingConfirmCallback = null;
  let cleanupFns = [];

  // Live timer state (tracks active question time + total set time)
  let timerIntervalId = null;
  let activeTickStartMs = null;
  let activeTickQId = null;
  let unsubLive = null;

  function dataRef() {
    return window.SeriesChapterData || { QUESTIONS: [], SECTIONS: [] };
  }

  function lang() {
    if (window.TrishaktiLang && typeof window.TrishaktiLang.get === 'function') {
      return window.TrishaktiLang.get();
    }
    const l = appState.filters && appState.filters.lang;
    return l === 'en' || l === 'hi' ? l : 'bilingual';
  }

  function tr(en, hi, sep = ' / ') {
    const mode = lang();
    if (mode === 'en') return en;
    if (mode === 'hi') return hi;
    return en === hi ? en : `${en}${sep}${hi}`;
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

  // =========================================================================
  // LOCALIZED QUESTION / SECTION HELPERS
  // =========================================================================
  function getSectionTitle(sec) {
    if (!sec) return tr('Practice Set', 'प्रैक्टिस सेट');
    return tr(sec.titleEn, sec.titleHi, ' • ');
  }

  function getSectionSub(sec) {
    return tr(sec.subEn, sec.subHi, ' • ');
  }

  function getSectionBadge(sec) {
    if (!sec.badgeEn) return '';
    return tr(sec.badgeEn, sec.badgeHi, ' | ');
  }

  function getSectionDesc(sec) {
    return tr(sec.descEn, sec.descHi, ' — ');
  }

  function getSessionDisplayTitle(sessionOrSaved) {
    if (!sessionOrSaved) return tr('Practice Set', 'प्रैक्टिस सेट');
    const sec = dataRef().SECTIONS.find(s => s.id === sessionOrSaved.sectionId);
    if (sec) return getSectionTitle(sec);
    return sessionOrSaved.sectionTitle || tr('Practice Set', 'प्रैक्टिस सेट');
  }

  function getQuestionPattern(q) {
    return tr(q.patternEn, q.patternHi, ' | ');
  }

  function getQuestionSteps(q) {
    const mode = lang();
    if (mode === 'en') return q.stepsEn || [];
    if (mode === 'hi') return q.stepsHi || [];
    const en = q.stepsEn || [];
    const hi = q.stepsHi || [];
    return en.map((line, i) => {
      const hLine = hi[i];
      if (!hLine || hLine === line) return line;
      return `${line} (${hLine})`;
    });
  }

  function getQuestionTip(q) {
    return tr(q.tipEn, q.tipHi, ' | ');
  }

  function getCategoryLabel(catKey) {
    const map = {
      basic: ['Basic Series', 'बेसिक सीरीज'],
      multiply: ['Multiply (+/-)', 'मल्टीप्लाई (+/-)'],
      step: ['Step Form', 'स्टेप फॉर्म'],
      mix: ['Mix Series', 'मिक्स्ड सीरीज'],
      illogical: ['Illogical', 'इललॉजिकल'],
      high: ['High Level', 'हाई लेवल'],
      wrong: ['Wrong Number', 'गलत संख्या']
    };
    const pair = map[catKey] || ['Number Series', 'संख्या श्रृंखला'];
    return tr(pair[0], pair[1]);
  }

  function getLevelLabel(level) {
    const map = {
      Easy: ['Easy', 'आसान'],
      Medium: ['Medium', 'मध्यम'],
      Hard: ['Hard', 'कठिन']
    };
    const pair = map[level];
    return pair ? tr(pair[0], pair[1]) : level;
  }

  function getStreakPraise(streak) {
    if (streak >= 10) return { en: 'Unstoppable! 🏆', hi: 'लाजवाब! 🏆', color: 'bg-purple-100 text-purple-800 border-purple-300' };
    if (streak >= 7) return { en: 'Perfect! 🔥', hi: 'परफेक्ट! 🔥', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    if (streak >= 5) return { en: 'Great! 🌟', hi: 'शानदार! 🌟', color: 'bg-blue-100 text-blue-800 border-blue-300' };
    if (streak >= 3) return { en: 'Better! ⚡', hi: 'बहुत बढ़िया! ⚡', color: 'bg-amber-100 text-amber-800 border-amber-300' };
    if (streak >= 1) return { en: 'Good! 👍', hi: 'अच्छा! 👍', color: 'bg-teal-100 text-teal-800 border-teal-300' };
    return { en: '', hi: '', color: 'bg-slate-100 text-slate-600 border-slate-200' };
  }

  function getPraiseText(praise) {
    if (!praise || (!praise.en && !praise.hi)) return '';
    return tr(praise.en, praise.hi, ' • ');
  }

  function getSetRating(accuracy, bestStreak) {
    if (accuracy >= 90 || bestStreak >= 7) return { en: 'Perfect! 🔥', hi: 'परफेक्ट! 🔥', emoji: '🏆', cls: 'bg-emerald-100 text-emerald-800 border border-emerald-200' };
    if (accuracy >= 75 || bestStreak >= 5) return { en: 'Great! 🌟', hi: 'शानदार! 🌟', emoji: '🌟', cls: 'bg-blue-100 text-blue-800 border border-blue-200' };
    if (accuracy >= 55 || bestStreak >= 3) return { en: 'Better! ⚡', hi: 'बहुत बढ़िया! ⚡', emoji: '⚡', cls: 'bg-amber-100 text-amber-800 border border-amber-200' };
    if (accuracy >= 35) return { en: 'Good! 👍', hi: 'अच्छा! 👍', emoji: '👍', cls: 'bg-teal-100 text-teal-800 border border-teal-200' };
    return { en: 'Keep Practicing 💪', hi: 'अभ्यास जारी रखें 💪', emoji: '💪', cls: 'bg-slate-100 text-slate-700 border border-slate-200' };
  }

  function buildLangToggleHtml(extraClass = '') {
    const mode = lang();
    const btnCls = (key) =>
      `lang-btn py-1.5 px-2.5 rounded-lg transition text-[11px] font-bold ${mode === key ? 'bg-blue-600 text-white shadow-subtle' : 'text-slate-600 hover:text-slate-900'}`;
    return `
      <div class="inline-grid grid-cols-3 bg-slate-100 p-0.5 rounded-xl border border-slate-200 ${extraClass}" role="group" aria-label="Language">
        <button type="button" data-lang="en" class="${btnCls('en')}">English</button>
        <button type="button" data-lang="hi" class="${btnCls('hi')}">हिंदी</button>
        <button type="button" data-lang="bilingual" class="${btnCls('bilingual')}">Bilingual</button>
      </div>
    `;
  }

  // =========================================================================
  // TEMPLATE
  // =========================================================================
  function getTemplateHtml() {
    const { QUESTIONS } = dataRef();
    const totalCount = QUESTIONS.length;
    const classroomCount = QUESTIONS.filter(q => q.source === 'classroom').length;
    const extraCount = QUESTIONS.filter(q => q.source === 'extra').length;

    return `
      <div class="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <!-- Sticky Compact Top Header -->
        <header class="sticky top-0 z-30 bg-white/95 modal-backdrop border-b border-slate-200">
          <div class="max-w-4xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <button id="nsBackChaptersBtn" type="button" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 focus-ring" aria-label="Back to Reasoning Chapters">
                ← <span id="lblBackChapters" class="hidden sm:inline"></span>
              </button>
              <button id="brandHomeBtn" type="button" class="flex items-center gap-2 text-left focus:outline-none min-w-0">
                <div class="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-extrabold text-sm shadow-sm shrink-0">
                  NS
                </div>
                <div class="leading-tight truncate">
                  <div id="lblBrandTitle" class="font-bold text-slate-900 text-sm sm:text-base truncate"></div>
                  <div id="lblBrandSub" class="text-[11px] text-slate-500 hidden sm:block"></div>
                </div>
              </button>
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button id="nsLivePill" type="button" class="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums transition" title="Live Students">
                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span id="nsLiveCount">1</span>
              </button>
              <div id="headerStreakPill" class="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                <span>🔥</span>
                <span id="headerStreakCount">0</span>
                <span id="headerStreakRank" class="hidden sm:inline text-[11px] font-semibold text-amber-700"></span>
              </div>

              <nav class="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold" aria-label="Chapter 1 Navigation">
                <button id="navHomeBtn" type="button" class="px-2.5 py-1.5 rounded-md transition bg-white text-blue-700 shadow-sm"></button>
                <button id="navPracticeBtn" type="button" class="px-2.5 py-1.5 rounded-md transition text-slate-600 hover:text-slate-900 hidden"></button>
                <button id="navSavedBtn" type="button" class="px-2.5 py-1.5 rounded-md transition text-slate-600 hover:text-slate-900 flex items-center gap-1">
                  <span id="lblNavSaved"></span>
                  <span id="navSavedCount" class="px-1.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold">0</span>
                </button>
              </nav>
            </div>
          </div>
        </header>

        <div id="toastContainer" class="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none w-[92%] max-w-md flex flex-col items-center gap-2"></div>

        <div id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle" class="fixed inset-0 z-50 bg-slate-900/50 modal-backdrop hidden items-center justify-center p-4">
          <div class="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-slate-200 animate-pop">
            <h3 id="confirmModalTitle" class="text-base font-bold text-slate-900 mb-1.5"></h3>
            <p id="confirmModalText" class="text-sm text-slate-600 mb-5"></p>
            <div class="flex items-center justify-end gap-2">
              <button id="confirmCancelBtn" type="button" class="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"></button>
              <button id="confirmOkBtn" type="button" class="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700"></button>
            </div>
          </div>
        </div>

        <!-- Live Students Quick Modal inside Chapter 1 -->
        <div id="nsLiveModal" role="dialog" aria-modal="true" class="fixed inset-0 z-50 bg-slate-900/50 modal-backdrop hidden items-center justify-center p-4">
          <div class="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl border border-slate-200 animate-pop space-y-3 max-h-[82vh] flex flex-col">
            <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <h3 id="lblNsLiveModalTitle" class="text-base font-extrabold text-slate-900"></h3>
              </div>
              <button id="nsLiveModalCloseBtn" type="button" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">✕</button>
            </div>
            <div id="nsLiveModalList" class="overflow-y-auto space-y-2 pr-1"></div>
          </div>
        </div>

        <main class="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-5">

          <!-- ==================== VIEW 1: HOME ==================== -->
          <section id="homeView" class="space-y-5">

            <div id="resumeBanner" class="hidden bg-blue-50 border border-blue-200 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-start gap-3">
                <div class="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center text-lg shrink-0">▶</div>
                <div>
                  <div id="lblResumeTag" class="text-xs font-bold uppercase tracking-wide text-blue-700"></div>
                  <div id="resumeBannerText" class="text-sm font-semibold text-slate-800 mt-0.5"></div>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button id="resumeSessionBtn" type="button" class="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm"></button>
                <button id="discardSessionBtn" type="button" class="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold"></button>
              </div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-subtle space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div class="text-[11px] font-bold uppercase tracking-wider text-blue-600 mb-0.5">Trishakti Reasoning • Chapter 01</div>
                  <h1 id="lblHomeTitle" class="text-lg sm:text-xl font-extrabold text-slate-900"></h1>
                  <p id="lblHomeSub" class="text-xs sm:text-sm text-slate-500 mt-0.5"></p>
                </div>
                <div class="flex items-center gap-2 text-xs">
                  <div class="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <div id="lblStatSolved" class="text-[10px] text-slate-500 font-semibold uppercase"></div>
                    <div id="statTotalSolved" class="font-extrabold text-slate-900 text-sm">0</div>
                  </div>
                  <div class="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                    <div id="lblStatAccuracy" class="text-[10px] text-emerald-700 font-semibold uppercase"></div>
                    <div id="statAccuracy" class="font-extrabold text-emerald-700 text-sm">0%</div>
                  </div>
                  <div class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
                    <div id="lblStatStreak" class="text-[10px] text-amber-700 font-semibold uppercase"></div>
                    <div id="statBestStreak" class="font-extrabold text-amber-700 text-sm">0</div>
                  </div>
                </div>
              </div>

              <!-- Language Selector Bar -->
              <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div class="flex items-center gap-2">
                  <span class="text-base" aria-hidden="true">🌐</span>
                  <span id="lblLangSelect" class="text-xs font-bold text-slate-700 uppercase tracking-wide"></span>
                </div>
                <div id="homeLangMount"></div>
              </div>

              <!-- Filters: Source, Difficulty, Mode -->
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100">
                <div>
                  <label id="lblFilterSource" class="block text-[11px] font-bold text-slate-500 uppercase mb-1"></label>
                  <div class="grid grid-cols-3 bg-slate-100 p-0.5 rounded-xl text-xs font-semibold" id="sourceFilterGroup">
                    <button type="button" data-source="all" class="source-btn py-1.5 rounded-lg" data-total="${totalCount}"></button>
                    <button type="button" data-source="classroom" class="source-btn py-1.5 rounded-lg"></button>
                    <button type="button" data-source="extra" class="source-btn py-1.5 rounded-lg"></button>
                  </div>
                </div>

                <div>
                  <label id="lblFilterLevel" class="block text-[11px] font-bold text-slate-500 uppercase mb-1"></label>
                  <div class="grid grid-cols-4 bg-slate-100 p-0.5 rounded-xl text-xs font-semibold" id="levelFilterGroup">
                    <button type="button" data-level="all" class="level-btn py-1.5 rounded-lg"></button>
                    <button type="button" data-level="Easy" class="level-btn py-1.5 rounded-lg"></button>
                    <button type="button" data-level="Medium" class="level-btn py-1.5 rounded-lg"></button>
                    <button type="button" data-level="Hard" class="level-btn py-1.5 rounded-lg"></button>
                  </div>
                </div>

                <div>
                  <label id="lblFilterMode" class="block text-[11px] font-bold text-slate-500 uppercase mb-1"></label>
                  <div class="grid grid-cols-2 bg-slate-100 p-0.5 rounded-xl text-xs font-semibold" id="modeFilterGroup">
                    <button type="button" data-mode="mcq" class="mode-btn py-1.5 rounded-lg"></button>
                    <button type="button" data-mode="type" class="mode-btn py-1.5 rounded-lg"></button>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-2.5 px-1">
                <h2 id="lblSectionsHeading" class="text-sm font-bold text-slate-700 uppercase tracking-wide"></h2>
                <span id="lblSectionsHint" class="text-xs text-slate-500"></span>
              </div>
              <div id="sectionsGrid" class="grid grid-cols-1 sm:grid-cols-2 gap-3"></div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-subtle">
              <div class="flex items-center justify-between mb-3">
                <div>
                  <h2 id="lblSavedPreviewHeading" class="text-sm sm:text-base font-bold text-slate-900"></h2>
                  <p id="lblSavedPreviewSub" class="text-xs text-slate-500"></p>
                </div>
                <button id="homeViewAllSavedBtn" type="button" class="text-xs font-bold text-blue-600 hover:text-blue-800"></button>
              </div>
              <div id="homeSavedPreview" class="space-y-2.5"></div>
            </div>

          </section>

          <!-- ==================== VIEW 2: PRACTICE ARENA ==================== -->
          <section id="practiceView" class="hidden space-y-4">

            <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-subtle space-y-3">
              <div class="flex items-center justify-between gap-2">
                <button id="backToSectionsBtn" type="button" class="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg shrink-0"></button>
                <div class="text-center flex-1 min-w-0">
                  <div id="practiceSectionTitle" class="text-sm font-extrabold text-slate-900 truncate"></div>
                  <div id="practiceProgressText" class="text-[11px] text-slate-500 font-semibold"></div>
                </div>
                <button id="finishSetEarlyBtn" type="button" class="text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg shrink-0"></button>
              </div>

              <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div id="practiceProgressBar" class="h-full bg-blue-600 rounded-full transition-all duration-300" style="width: 0%"></div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-2 flex-wrap">
                  <span id="practiceScoreChip" class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">✓ 0</span>
                  <span id="practiceWrongChip" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold border border-rose-200">✗ 0</span>
                  <span id="practiceQTimerChip" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-extrabold border border-slate-200 tabular-nums" title="Time on current question">⏱ 00:00</span>
                  <span id="practiceTotalTimerChip" class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-bold border border-blue-200 tabular-nums" title="Total set time">🕒 00:00</span>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                  <div id="practiceLangMount"></div>
                  <div id="practiceStreakBanner" class="px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold flex items-center gap-1.5">
                    <span>🔥 <span id="lblStreakChipPrefix"></span> <span id="practiceStreakNum">0</span></span>
                    <span id="practiceStreakLabel" class="text-amber-700"></span>
                  </div>
                </div>
              </div>
            </div>

            <div id="questionCard" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-subtle space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span id="qSourceBadge" class="px-2.5 py-1 rounded-full text-[11px] font-bold"></span>
                  <span id="qMustKnowBadge" class="hidden px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300"></span>
                  <span id="qLevelBadge" class="px-2.5 py-1 rounded-full text-[11px] font-bold"></span>
                  <span id="qTypeBadge" class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700"></span>
                </div>
                <button id="toggleModeInPracticeBtn" type="button" class="text-[11px] font-bold text-blue-600 hover:underline"></button>
              </div>

              <div id="qInstruction" class="text-xs sm:text-sm font-semibold text-slate-600"></div>

              <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-6 text-center">
                <div id="qSeriesDisplay" class="series-display text-xl sm:text-3xl font-extrabold text-slate-900 leading-relaxed break-words"></div>
              </div>

              <div id="mcqOptionsArea" class="grid grid-cols-2 gap-2.5 sm:gap-3"></div>

              <div id="typeAnswerArea" class="hidden space-y-2.5">
                <div class="flex gap-2">
                  <input id="typeAnswerInput" type="text" inputmode="decimal" autocomplete="off" class="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
                  <button id="submitTypeAnswerBtn" type="button" class="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-subtle shrink-0"></button>
                </div>
                <p id="lblTypeHint" class="text-[11px] text-slate-500"></p>
              </div>

              <div id="answerFeedbackBox" class="hidden rounded-xl p-3.5 border text-sm font-semibold animate-pop"></div>

              <div id="detailedSolutionBox" class="hidden rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 sm:p-5 space-y-3 animate-pop">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/80 pb-2.5">
                  <div class="flex items-center gap-2">
                    <span class="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">✓</span>
                    <h3 id="lblSolHeading" class="font-extrabold text-indigo-950 text-sm sm:text-base"></h3>
                  </div>
                  <span id="solFinalAnswerBadge" class="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs sm:text-sm font-extrabold"></span>
                </div>

                <div class="bg-white rounded-xl p-3 border border-indigo-100">
                  <div id="lblSolPattern" class="text-[11px] font-bold uppercase tracking-wide text-indigo-600"></div>
                  <div id="solPatternText" class="text-sm sm:text-base font-bold text-slate-900 mt-0.5"></div>
                </div>

                <div class="bg-white rounded-xl p-3 border border-indigo-100 space-y-1.5">
                  <div id="lblSolSteps" class="text-[11px] font-bold uppercase tracking-wide text-indigo-600"></div>
                  <ul id="solStepsList" class="space-y-1.5 text-sm text-slate-800 font-medium"></ul>
                </div>

                <div class="bg-amber-50 rounded-xl p-3 border border-amber-200">
                  <div id="lblSolTip" class="text-[11px] font-bold uppercase tracking-wide text-amber-800"></div>
                  <div id="solTipText" class="text-xs sm:text-sm text-amber-950 mt-0.5 leading-relaxed"></div>
                </div>
              </div>

              <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button id="prevQBtn" type="button" class="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold disabled:opacity-40"></button>
                <button id="showSolBtn" type="button" class="px-3.5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-bold"></button>
                <button id="nextQBtn" type="button" class="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-subtle"></button>
              </div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-subtle">
              <div class="flex items-center justify-between mb-2">
                <span id="lblPaletteTitle" class="text-xs font-bold text-slate-600"></span>
                <button id="reshuffleActiveBtn" type="button" class="text-xs font-bold text-blue-600 hover:underline"></button>
              </div>
              <div id="questionPalette" class="flex flex-wrap gap-1.5"></div>
            </div>

          </section>

          <!-- ==================== VIEW 3: SET SUMMARY & SCOREBOARD ==================== -->
          <section id="summaryView" class="hidden space-y-4">
            <div class="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 text-center shadow-subtle space-y-4 animate-pop">
              <div id="summaryEmoji" class="text-5xl">🏆</div>
              <div>
                <div id="summaryRatingBadge" class="inline-block px-4 py-1 rounded-full text-sm font-extrabold mb-2"></div>
                <h2 id="summaryTitle" class="text-xl sm:text-2xl font-extrabold text-slate-900"></h2>
                <p id="summarySubtitle" class="text-xs sm:text-sm text-slate-500 mt-1"></p>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-2xl mx-auto pt-2">
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div id="lblSumScore" class="text-[11px] font-bold text-slate-500 uppercase"></div>
                  <div id="summaryScore" class="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">0/0</div>
                </div>
                <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <div id="lblSumAcc" class="text-[11px] font-bold text-emerald-700 uppercase"></div>
                  <div id="summaryAccuracy" class="text-lg sm:text-xl font-extrabold text-emerald-700 mt-0.5 tabular-nums">0%</div>
                </div>
                <div class="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <div id="lblSumStreak" class="text-[11px] font-bold text-amber-700 uppercase"></div>
                  <div id="summaryBestStreak" class="text-lg sm:text-xl font-extrabold text-amber-700 mt-0.5 tabular-nums">0 🔥</div>
                </div>
                <div class="bg-blue-50 border border-blue-200 rounded-xl p-3">
                  <div id="lblSumTime" class="text-[11px] font-bold text-blue-700 uppercase"></div>
                  <div id="summaryTotalTime" class="text-lg sm:text-xl font-extrabold text-blue-800 mt-0.5 tabular-nums">00:00</div>
                </div>
              </div>

              <div id="summarySpeedHighlights" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-2xl mx-auto text-left text-xs"></div>

              <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button id="summaryRepracticeBtn" type="button" class="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-subtle"></button>
                <button id="summaryReviewBtn" type="button" class="px-5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-sm font-bold"></button>
                <button id="summaryHomeBtn" type="button" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"></button>
              </div>
            </div>

            <!-- Section-wise Time Breakdown -->
            <div id="summarySectionBreakdownCard" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-subtle space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 id="lblSumSectionBreakdown" class="text-sm sm:text-base font-extrabold text-slate-900"></h3>
                <span id="lblSumSectionHint" class="text-[11px] font-semibold text-slate-500"></span>
              </div>
              <div id="summarySectionBreakdown" class="space-y-2.5"></div>
            </div>

            <!-- Question-by-Question Time Scoreboard -->
            <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-subtle space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 id="lblSumBoardTitle" class="text-sm sm:text-base font-extrabold text-slate-900"></h3>
                <span id="lblSumBoardHint" class="text-[11px] font-semibold text-slate-500"></span>
              </div>
              <div id="summaryScoreboardList" class="overflow-x-auto"></div>
            </div>
          </section>

          <!-- ==================== VIEW 4: SAVED SETS ==================== -->
          <section id="savedSetsView" class="hidden space-y-4">
            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-subtle flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="lblSavedPageTitle" class="text-lg font-extrabold text-slate-900"></h2>
                <p id="lblSavedPageSub" class="text-xs text-slate-500"></p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <div id="savedLangMount"></div>
                <button id="clearAllSavedBtn" type="button" class="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200"></button>
                <button id="savedBackHomeBtn" type="button" class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200"></button>
              </div>
            </div>

            <div id="savedSetsList" class="space-y-3"></div>
          </section>

          <!-- ==================== VIEW 5: SAVED SET REVIEW ==================== -->
          <section id="reviewView" class="hidden space-y-4">
            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-subtle flex flex-wrap items-center justify-between gap-3">
              <div>
                <div id="reviewSetTitle" class="text-base sm:text-lg font-extrabold text-slate-900"></div>
                <div id="reviewSetMeta" class="text-xs text-slate-500 mt-0.5"></div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <div id="reviewLangMount"></div>
                <button id="reviewRepracticeBtn" type="button" class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"></button>
                <button id="reviewBackBtn" type="button" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"></button>
              </div>
            </div>
            <div id="reviewQuestionsList" class="space-y-3"></div>
          </section>

        </main>

        <footer id="nsFooter" class="text-center py-4 text-[11px] text-slate-400 border-t border-slate-200/70 bg-white mt-auto" data-class="${classroomCount}" data-extra="${extraCount}"></footer>
      </div>
    `;
  }

  // =========================================================================
  // STATIC UI TEXT SYNC (Updates immediately when language changes!)
  // =========================================================================
  function syncStaticLabels() {
    const { QUESTIONS } = dataRef();
    const totalCount = QUESTIONS.length;
    const classroomCount = QUESTIONS.filter(q => q.source === 'classroom').length;
    const extraCount = QUESTIONS.filter(q => q.source === 'extra').length;

    el('lblBackChapters').textContent = tr('Chapters', 'अध्याय', ' / ');
    el('lblBrandTitle').textContent = tr('Series • Ch 01', 'श्रृंखला • Ch 01', ' • ');
    el('lblBrandSub').textContent = tr('Number Series Practice Hub', 'संख्या श्रृंखला प्रैक्टिस हब', ' | ');
    el('navHomeBtn').textContent = tr('Sections', 'सेक्शन');
    el('navPracticeBtn').textContent = tr('Practice', 'अभ्यास');
    el('lblNavSaved').textContent = tr('Saved', 'सेव्ड');

    el('lblResumeTag').textContent = tr('Saved Progress Found (Auto-Saved)', 'अधूरी प्रैक्टिस मिली (ऑटो-सेव्ड)', ' • ');
    el('resumeSessionBtn').textContent = tr('Resume Practice', 'जारी रखें');
    el('discardSessionBtn').textContent = tr('Discard', 'हटाएँ');

    el('lblHomeTitle').textContent = tr('Practice Topic by Topic', 'टॉपिक के क्रम से प्रैक्टिस करें');
    el('lblHomeSub').textContent = tr(
      'Pick weak topics • Step-by-step solutions • Random order • Auto-save',
      'कमज़ोर टॉपिक चुनें • हर सवाल का विस्तृत हल • रैंडम ऑर्डर • ऑटो-सेव',
      ' | '
    );
    el('lblStatSolved').textContent = tr('Solved', 'हल');
    el('lblStatAccuracy').textContent = tr('Accuracy', 'सटीकता');
    el('lblStatStreak').textContent = tr('Best Streak', 'सर्वश्रेष्ठ स्ट्रीक');

    el('lblLangSelect').textContent = tr('Language', 'भाषा');
    const langHtml = buildLangToggleHtml();
    ['homeLangMount', 'practiceLangMount', 'savedLangMount', 'reviewLangMount'].forEach(id => {
      const box = el(id);
      if (box) box.innerHTML = langHtml;
    });

    el('lblFilterSource').textContent = tr('Question Type', 'प्रश्न प्रकार');
    const srcBtns = mountEl.querySelectorAll('.source-btn');
    srcBtns.forEach(btn => {
      const s = btn.dataset.source;
      if (s === 'all') btn.textContent = tr(`All (${totalCount})`, `सभी (${totalCount})`, ' / ');
      if (s === 'classroom') btn.textContent = tr('Classroom', 'क्लासरूम');
      if (s === 'extra') btn.textContent = tr('Extra', 'एक्स्ट्रा');
    });

    el('lblFilterLevel').textContent = tr('Difficulty Level', 'कठिनाई स्तर');
    mountEl.querySelectorAll('.level-btn').forEach(btn => {
      const l = btn.dataset.level;
      if (l === 'all') btn.textContent = tr('All', 'सभी');
      if (l === 'Easy') btn.textContent = tr('Easy', 'आसान');
      if (l === 'Medium') btn.textContent = tr('Med', 'मध्यम');
      if (l === 'Hard') btn.textContent = tr('Hard', 'कठिन');
    });

    el('lblFilterMode').textContent = tr('Answer Mode', 'उत्तर मोड');
    mountEl.querySelectorAll('.mode-btn').forEach(btn => {
      const m = btn.dataset.mode;
      if (m === 'mcq') btn.textContent = tr('MCQ Options', 'MCQ विकल्प');
      if (m === 'type') btn.textContent = tr('Type Answer', 'उत्तर लिखें');
    });

    el('lblSectionsHeading').textContent = tr('Practice Sections', 'क्रमवार प्रैक्टिस सेक्शन');
    el('lblSectionsHint').textContent = tr('Click a topic to start', 'टॉपिक पर क्लिक करें');

    el('lblSavedPreviewHeading').textContent = tr('Saved Sets', 'सेव्ड सेट्स');
    el('lblSavedPreviewSub').textContent = tr(
      'Completed sets stay saved here — review solutions or re-practice anytime',
      'सॉल्व किए गए सेट यहाँ सेव रहते हैं — कभी भी हल देखें या फिर से प्रैक्टिस करें'
    );
    el('homeViewAllSavedBtn').textContent = tr('View All →', 'सभी देखें →');

    el('backToSectionsBtn').textContent = tr('← Sections', '← सेक्शन');
    el('finishSetEarlyBtn').textContent = tr('Finish & Save', 'समाप्त व सेव');
    el('lblStreakChipPrefix').textContent = tr('Streak:', 'स्ट्रीक:');
    el('submitTypeAnswerBtn').textContent = tr('Check', 'जाँचें');
    el('typeAnswerInput').placeholder = tr(
      'Type your answer (e.g. 64 or 31, 30)',
      'अपना उत्तर लिखें (जैसे: 64 या 31, 30)'
    );
    el('lblTypeHint').textContent = tr(
      'Use a comma for double blanks (e.g. 31, 30).',
      'डबल ब्लैंक के लिए कॉमा लगाएँ (उदा. 31, 30)।'
    );

    el('lblSolHeading').textContent = tr('Detailed Solution', 'विस्तृत हल');
    el('lblSolPattern').textContent = tr('Pattern', 'नियम');
    el('lblSolSteps').textContent = tr('Step-by-Step', 'चरण-दर-चरण हल');
    el('lblSolTip').textContent = tr('💡 Exam Tip — How to Spot It?', '💡 Exam Tip — कैसे पहचानें?');
    el('prevQBtn').textContent = tr('← Prev', '← पिछला');
    el('showSolBtn').textContent = tr('Show Solution', 'हल देखें');
    el('lblPaletteTitle').textContent = tr('Question Palette (Random Order)', 'प्रश्न पैनल (रैंडम ऑर्डर)');
    el('reshuffleActiveBtn').textContent = tr('🔀 Re-Shuffle Set', '🔀 फिर से शफल करें');

    el('summarySubtitle').textContent = tr(
      'This set has been saved to your "Saved Sets" section.',
      'यह सेट आपके "सेव्ड सेट्स" सेक्शन में सेव हो गया है।'
    );
    el('lblSumScore').textContent = tr('Score', 'स्कोर');
    el('lblSumAcc').textContent = tr('Accuracy', 'सटीकता');
    el('lblSumStreak').textContent = tr('Best Streak', 'बेस्ट स्ट्रीक');
    el('lblSumTime').textContent = tr('Total Time', 'कुल समय');
    el('lblSumSectionBreakdown').textContent = tr('⏱ Section-wise Time Breakdown', '⏱ सेक्शन-वार समय विवरण');
    el('lblSumSectionHint').textContent = tr('Where you spent your time', 'किस सेक्शन में कितना समय लगा');
    el('lblSumBoardTitle').textContent = tr('📊 Question-by-Question Scoreboard', '📊 प्रत्येक प्रश्न का स्कोरबोर्ड');
    el('lblSumBoardHint').textContent = tr('Speed & result for every question', 'हर प्रश्न का परिणाम और समय');
    el('summaryRepracticeBtn').textContent = tr('🔀 Re-Practice (Shuffled)', '🔀 फिर प्रैक्टिस (शफल)');
    el('summaryReviewBtn').textContent = tr('📖 Review Solutions', '📖 हल देखें');
    el('summaryHomeBtn').textContent = tr('All Sections', 'सभी सेक्शन');

    el('lblSavedPageTitle').textContent = tr('Saved Sets', 'सेव्ड सेट्स');
    el('lblSavedPageSub').textContent = tr(
      'All your completed practice sets are safely stored in your browser.',
      'आपके सभी पूरे किए गए प्रैक्टिस सेट ब्राउज़र में सुरक्षित हैं।'
    );
    el('clearAllSavedBtn').textContent = tr('Clear History', 'हिस्ट्री मिटाएँ');
    el('savedBackHomeBtn').textContent = tr('← Sections', '← सेक्शन');
    el('reviewRepracticeBtn').textContent = tr('🔀 Re-Practice Shuffled', '🔀 शफल प्रैक्टिस');
    el('reviewBackBtn').textContent = tr('← Back', '← वापस');

    el('confirmCancelBtn').textContent = tr('Cancel', 'रद्द करें');
    el('confirmOkBtn').textContent = tr('Confirm', 'पुष्टि करें');

    el('nsFooter').textContent = tr(
      `Trishakti Reasoning • Chapter 01: Series • ${classroomCount} Classroom (PDF Q1–Q49) + ${extraCount} Extra Questions • Auto-Saved Locally`,
      `त्रिशक्ति रीजनिंग • अध्याय 01: श्रृंखला • ${classroomCount} क्लासरूम (PDF Q1–Q49) + ${extraCount} एक्स्ट्रा प्रश्न • लोकल ऑटो-सेव`,
      ' | '
    );
  }

  function applyLanguage(newLang) {
    if (!['en', 'hi', 'bilingual'].includes(newLang)) return;
    if (window.TrishaktiLang && typeof window.TrishaktiLang.set === 'function') {
      window.TrishaktiLang.set(newLang);
    }
    if (window.TrishaktiAuth && typeof window.TrishaktiAuth.updateUserLanguage === 'function') {
      window.TrishaktiAuth.updateUserLanguage(newLang);
    }
    appState.filters.lang = newLang;
    saveState();
    syncStaticLabels();
    if (currentView === 'home') renderHome();
    if (currentView === 'practice') renderPracticeQuestion();
    if (currentView === 'saved') renderSavedSetsPage();
    if (currentView === 'review') renderReviewPage();
    if (currentView === 'summary') refreshSummaryLanguage();
    updateHeader();
    const labelMap = {
      en: 'Website language changed to English',
      hi: 'पूरी वेबसाइट की भाषा हिंदी चुनी गई',
      bilingual: 'Language: Bilingual (English + हिंदी)'
    };
    showToast(labelMap[newLang], 'info');
  }

  // =========================================================================
  // STATE & STORAGE (PURE LOCALSTORAGE)
  // =========================================================================
  function loadState() {
    const uid = currentUser ? currentUser.uid : 'guest';
    const parsed = window.TrishaktiStorage.readLocal(STORAGE_PREFIX, uid);
    const globalLang = window.TrishaktiLang ? window.TrishaktiLang.get() : 'bilingual';
    if (parsed && typeof parsed === 'object') {
      appState = {
        filters: { source: 'all', level: 'all', mode: 'mcq', ...(parsed.filters || {}), lang: globalLang },
        stats: { totalSolved: 0, totalCorrect: 0, currentStreak: 0, bestStreak: 0, ...(parsed.stats || {}) },
        activeSession: parsed.activeSession || null,
        savedSets: Array.isArray(parsed.savedSets) ? parsed.savedSets : [],
        lastView: ['home', 'practice', 'summary', 'saved', 'review'].includes(parsed.lastView) ? parsed.lastView : 'home',
        activeReviewSetId: parsed.activeReviewSetId || null,
        scrollPositions: parsed.scrollPositions && typeof parsed.scrollPositions === 'object' ? parsed.scrollPositions : {},
        updatedAt: Number(parsed.updatedAt) || 0
      };
      activeReviewSetId = appState.activeReviewSetId;
    } else {
      appState = {
        filters: { source: 'all', level: 'all', mode: 'mcq', lang: globalLang },
        stats: { totalSolved: 0, totalCorrect: 0, currentStreak: 0, bestStreak: 0 },
        activeSession: null,
        savedSets: [],
        lastView: 'home',
        activeReviewSetId: null,
        scrollPositions: {},
        updatedAt: 0
      };
      activeReviewSetId = null;
    }
  }

  function persistCurrentScroll() {
    if (!appState.scrollPositions || typeof appState.scrollPositions !== 'object') {
      appState.scrollPositions = {};
    }
    appState.scrollPositions[currentView] = Math.max(0, Math.round(window.scrollY || window.pageYOffset || 0));
  }

  function computeSectionStats() {
    const secStats = {};
    appState.savedSets.forEach(s => {
      if (!s || !Array.isArray(s.questionIds)) return;
      s.questionIds.forEach(qId => {
        const q = getQuestionById(qId);
        const rec = s.answers ? s.answers[qId] : null;
        if (!q || !rec || rec.userAnswer === null) return;
        const cat = q.categories && q.categories[0] ? q.categories[0] : 'basic';
        if (!secStats[cat]) secStats[cat] = { solved: 0, correct: 0 };
        secStats[cat].solved += 1;
        if (rec.isCorrect) secStats[cat].correct += 1;
      });
    });
    if (appState.activeSession && appState.activeSession.answers) {
      Object.entries(appState.activeSession.answers).forEach(([qId, rec]) => {
        const q = getQuestionById(qId);
        if (!q || !rec || rec.userAnswer === null) return;
        const cat = q.categories && q.categories[0] ? q.categories[0] : 'basic';
        if (!secStats[cat]) secStats[cat] = { solved: 0, correct: 0 };
        secStats[cat].solved += 1;
        if (rec.isCorrect) secStats[cat].correct += 1;
      });
    }
    return secStats;
  }

  function pushLiveActivity() {
    if (!window.TrishaktiLive) return;
    let label = 'Ch 01: Series (Sections)';
    let secKey = null;
    if (currentView === 'practice' && appState.activeSession) {
      const s = appState.activeSession;
      const qId = s.questionIds[s.currentIndex];
      const q = getQuestionById(qId);
      secKey = q && q.categories && q.categories[0] ? q.categories[0] : (s.sectionId !== 'all_mixed' ? s.sectionId : 'basic');
      const sec = dataRef().SECTIONS.find(item => item.id === s.sectionId);
      label = `Ch 01: ${sec ? sec.titleEn : 'Series'} (Q${s.currentIndex + 1}/${s.questionIds.length})`;
    } else if (currentView === 'summary') {
      label = 'Ch 01: Viewing Scoreboard';
    } else if (currentView === 'saved') {
      label = 'Ch 01: Saved Sets';
    } else if (currentView === 'review') {
      label = 'Ch 01: Reviewing Solutions';
    }
    window.TrishaktiLive.setActivity(`series:${currentView}`, label, secKey);
  }

  function renderNsLiveUi(onlineRows) {
    const countEl = el('nsLiveCount');
    const modal = el('nsLiveModal');
    const listEl = el('nsLiveModalList');
    const titleEl = el('lblNsLiveModalTitle');
    const rows = Array.isArray(onlineRows) ? onlineRows : [];
    const me = currentUser;
    const myUid = me ? me.uid : null;
    let display = [...rows];
    if (me && !display.some(r => r.student_id === myUid)) {
      display.unshift({
        student_id: myUid,
        student_name: me.displayName,
        current_activity: 'Ch 01: Series',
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

  function saveState() {
    const uid = currentUser ? currentUser.uid : 'guest';
    appState.lastView = currentView;
    appState.activeReviewSetId = activeReviewSetId;
    appState.updatedAt = Date.now();
    window.TrishaktiStorage.writeLocal(STORAGE_PREFIX, uid, appState);
    if (typeof onProgressCallback === 'function') {
      onProgressCallback();
    }
  }

  // =========================================================================
  // HELPERS
  // =========================================================================
  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getQuestionById(id) {
    return dataRef().QUESTIONS.find(q => q.id === id);
  }

  function getFilteredQuestionsForSection(sectionId) {
    return dataRef().QUESTIONS.filter(q => {
      const matchSection = sectionId === 'all_mixed' ? true : q.categories.includes(sectionId);
      const matchSource = appState.filters.source === 'all' ? true : q.source === appState.filters.source;
      const matchLevel = appState.filters.level === 'all' ? true : q.level === appState.filters.level;
      return matchSection && matchSource && matchLevel;
    });
  }

  function formatSeriesHtml(seriesStr) {
    return esc(seriesStr)
      .replace(/____/g, '<span class="blank-pill">?</span>')
      .replace(/___/g, '<span class="blank-pill">?</span>')
      .replace(/\?/g, '<span class="blank-pill">?</span>');
  }

  function normalizeAns(val) {
    return String(val || '').trim().replace(/\s+/g, ' ').replace(/,\s*/g, ', ').toLowerCase();
  }

  function checkUserAnswer(q, rawInput) {
    const norm = normalizeAns(rawInput);
    if (!norm) return false;
    const accepted = q.acceptedAnswers ? q.acceptedAnswers : [q.answer];
    return accepted.some(a => normalizeAns(a) === norm);
  }

  function formatDateShort(ts) {
    try {
      const d = new Date(ts);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ' • ' +
        d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '';
    }
  }

  // =========================================================================
  // LIVE QUESTION & TOTAL SET TIMER ENGINE (ACTIVE-TIME ONLY, REFRESH-SAFE)
  // =========================================================================
  function ensureQuestionTimesMap(session) {
    if (!session) return {};
    if (!session.questionTimes || typeof session.questionTimes !== 'object') {
      session.questionTimes = {};
    }
    return session.questionTimes;
  }

  function formatTimeMMSS(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = n => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function formatTimeShort(totalSec) {
    const s = Math.max(0, Math.round(Number(totalSec) || 0));
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }

  function getTotalSessionSeconds(session, includeLiveDelta = true) {
    if (!session || !session.questionTimes) return 0;
    let total = 0;
    Object.values(session.questionTimes).forEach(v => {
      total += Number(v) || 0;
    });
    if (includeLiveDelta && activeTickStartMs !== null && activeTickQId) {
      total += Math.max(0, (Date.now() - activeTickStartMs) / 1000);
    }
    return total;
  }

  function getQuestionLiveSeconds(session, qId) {
    if (!session) return 0;
    const map = ensureQuestionTimesMap(session);
    let sec = Number(map[qId]) || 0;
    if (activeTickStartMs !== null && activeTickQId === qId) {
      sec += Math.max(0, (Date.now() - activeTickStartMs) / 1000);
    }
    return sec;
  }

  function commitActiveTimer() {
    const s = appState.activeSession;
    if (s && activeTickStartMs !== null && activeTickQId) {
      const map = ensureQuestionTimesMap(s);
      const delta = Math.max(0, (Date.now() - activeTickStartMs) / 1000);
      // Cap a single uninterrupted tick at 15 min to guard against sleep spikes
      const safeDelta = Math.min(delta, 900);
      map[activeTickQId] = Number(((Number(map[activeTickQId]) || 0) + safeDelta).toFixed(2));
    }
    activeTickStartMs = null;
    activeTickQId = null;
  }

  function stopTimerInterval() {
    if (timerIntervalId !== null) {
      window.clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function renderTimerChips() {
    const qChip = el('practiceQTimerChip');
    const tChip = el('practiceTotalTimerChip');
    const s = appState.activeSession;
    if (!qChip || !tChip || !s || currentView !== 'practice') return;

    const qId = s.questionIds[s.currentIndex];
    const qSec = Math.floor(getQuestionLiveSeconds(s, qId));
    const totSec = Math.floor(getTotalSessionSeconds(s, true));
    const isAnswered = Boolean(s.answers && s.answers[qId]);

    qChip.textContent = `⏱ ${formatTimeMMSS(qSec)}`;
    if (isAnswered) {
      qChip.className = 'px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold border border-slate-200 tabular-nums';
    } else if (qSec < 30) {
      qChip.className = 'px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-extrabold border border-emerald-200 tabular-nums';
    } else if (qSec < 60) {
      qChip.className = 'px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-extrabold border border-amber-300 tabular-nums';
    } else {
      qChip.className = 'px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 font-extrabold border border-rose-300 tabular-nums';
    }

    tChip.textContent = `🕒 ${tr('Total', 'कुल')}: ${formatTimeMMSS(totSec)}`;
  }

  function syncQuestionTimer() {
    const s = appState.activeSession;
    const isVisible = document.visibilityState !== 'hidden';
    if (!s || currentView !== 'practice' || !isVisible) {
      commitActiveTimer();
      stopTimerInterval();
      return;
    }

    const qId = s.questionIds[s.currentIndex];
    const isAnswered = Boolean(s.answers && s.answers[qId]);

    if (activeTickQId && activeTickQId !== qId) {
      commitActiveTimer();
    }

    if (isAnswered) {
      commitActiveTimer();
      stopTimerInterval();
      renderTimerChips();
      return;
    }

    if (activeTickStartMs === null || activeTickQId !== qId) {
      activeTickQId = qId;
      activeTickStartMs = Date.now();
    }

    renderTimerChips();
    if (timerIntervalId === null) {
      timerIntervalId = window.setInterval(() => {
        if (document.visibilityState === 'hidden' || currentView !== 'practice') {
          commitActiveTimer();
          stopTimerInterval();
          return;
        }
        renderTimerChips();
      }, 1000);
    }
  }

  function showToast(message, type = 'info') {
    const container = el('toastContainer');
    if (!container) return;
    const node = document.createElement('div');
    const styles = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      streak: 'bg-amber-500 text-slate-950',
      info: 'bg-slate-900 text-white'
    };
    node.className = `px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold animate-pop ${styles[type] || styles.info}`;
    node.textContent = message;
    container.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity 0.25s';
      window.setTimeout(() => node.remove(), 260);
    }, 2200);
  }

  function openConfirmModal(title, text, onConfirm) {
    el('confirmModalTitle').textContent = title;
    el('confirmModalText').textContent = text;
    pendingConfirmCallback = onConfirm;
    const modal = el('confirmModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    const cancelBtn = el('confirmCancelBtn');
    if (cancelBtn) cancelBtn.focus();
  }

  function closeConfirmModal() {
    const modal = el('confirmModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    pendingConfirmCallback = null;
  }

  // =========================================================================
  // VIEW SWITCHING
  // =========================================================================
  function switchView(viewName, isRestore = false) {
    commitActiveTimer();
    if (viewName !== 'practice') {
      stopTimerInterval();
    }
    if (!isRestore) {
      persistCurrentScroll();
    }
    currentView = viewName;
    appState.lastView = viewName;
    appState.activeReviewSetId = activeReviewSetId;

    ['homeView', 'practiceView', 'summaryView', 'savedSetsView', 'reviewView'].forEach(id => {
      const node = el(id);
      if (node) node.classList.add('hidden');
    });
    const map = {
      home: 'homeView',
      practice: 'practiceView',
      summary: 'summaryView',
      saved: 'savedSetsView',
      review: 'reviewView'
    };
    const active = el(map[viewName]);
    if (active) active.classList.remove('hidden');
    syncStaticLabels();
    updateHeader();

    if (viewName === 'home') renderHome();
    if (viewName === 'practice') renderPracticeQuestion();
    if (viewName === 'saved') renderSavedSetsPage();
    if (viewName === 'review') renderReviewPage();
    if (viewName === 'summary') refreshSummaryLanguage();

    saveState();
    pushLiveActivity();
    if (isRestore) {
      const savedY = (appState.scrollPositions && appState.scrollPositions[viewName]) || 0;
      window.TrishaktiStorage.restoreScrollSoon(savedY);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function updateHeader() {
    const streak = appState.activeSession ? appState.activeSession.sessionStreak : appState.stats.currentStreak;
    const praise = getStreakPraise(streak);
    const praiseTxt = getPraiseText(praise);
    el('headerStreakCount').textContent = String(streak);
    el('headerStreakRank').textContent = praiseTxt ? `• ${praiseTxt}` : '';
    el('navSavedCount').textContent = String(appState.savedSets.length);

    const navHome = el('navHomeBtn');
    const navPractice = el('navPracticeBtn');
    const navSaved = el('navSavedBtn');

    if (appState.activeSession) navPractice.classList.remove('hidden');
    else navPractice.classList.add('hidden');

    const activeCls = ['bg-white', 'text-blue-700', 'shadow-sm'];
    const inactiveCls = ['text-slate-600', 'hover:text-slate-900'];

    [navHome, navPractice, navSaved].forEach(btn => {
      btn.classList.remove(...activeCls, ...inactiveCls);
    });

    if (currentView === 'home') {
      navHome.classList.add(...activeCls);
      navPractice.classList.add(...inactiveCls);
      navSaved.classList.add(...inactiveCls);
    } else if (currentView === 'practice' || currentView === 'summary') {
      navHome.classList.add(...inactiveCls);
      navPractice.classList.add(...activeCls);
      navSaved.classList.add(...inactiveCls);
    } else {
      navHome.classList.add(...inactiveCls);
      navPractice.classList.add(...inactiveCls);
      navSaved.classList.add(...activeCls);
    }
  }

  // =========================================================================
  // HOME VIEW
  // =========================================================================
  function renderHome() {
    const resumeBanner = el('resumeBanner');
    if (appState.activeSession && appState.activeSession.questionIds.length > 0) {
      const s = appState.activeSession;
      const answeredCount = Object.keys(s.answers || {}).length;
      el('resumeBannerText').textContent = tr(
        `${getSessionDisplayTitle(s)} — ${answeredCount}/${s.questionIds.length} solved (Paused at Q${s.currentIndex + 1})`,
        `${getSessionDisplayTitle(s)} — ${answeredCount}/${s.questionIds.length} हल (Q${s.currentIndex + 1} पर रुके थे)`,
        ' | '
      );
      resumeBanner.classList.remove('hidden');
    } else {
      resumeBanner.classList.add('hidden');
    }

    const solved = appState.stats.totalSolved;
    const acc = solved > 0 ? Math.round((appState.stats.totalCorrect / solved) * 100) : 0;
    el('statTotalSolved').textContent = String(solved);
    el('statAccuracy').textContent = `${acc}%`;
    el('statBestStreak').textContent = String(appState.stats.bestStreak);

    mountEl.querySelectorAll('.source-btn').forEach(btn => {
      const active = btn.dataset.source === appState.filters.source;
      btn.className = `source-btn py-1.5 rounded-lg transition ${active ? 'bg-white text-blue-700 shadow-subtle' : 'text-slate-600'}`;
    });
    mountEl.querySelectorAll('.level-btn').forEach(btn => {
      const active = btn.dataset.level === appState.filters.level;
      btn.className = `level-btn py-1.5 rounded-lg transition ${active ? 'bg-white text-blue-700 shadow-subtle' : 'text-slate-600'}`;
    });
    mountEl.querySelectorAll('.mode-btn').forEach(btn => {
      const active = btn.dataset.mode === appState.filters.mode;
      btn.className = `mode-btn py-1.5 rounded-lg transition ${active ? 'bg-white text-blue-700 shadow-subtle' : 'text-slate-600'}`;
    });

    const grid = el('sectionsGrid');
    grid.innerHTML = '';

    const accentStyles = {
      blue: 'bg-blue-50 text-blue-700 border-blue-200',
      emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      violet: 'bg-violet-50 text-violet-700 border-violet-200',
      amber: 'bg-amber-50 text-amber-700 border-amber-300',
      rose: 'bg-rose-50 text-rose-700 border-rose-200',
      cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      orange: 'bg-orange-50 text-orange-700 border-orange-200',
      indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200'
    };

    dataRef().SECTIONS.forEach(sec => {
      const matched = getFilteredQuestionsForSection(sec.id);
      const classCount = matched.filter(q => q.source === 'classroom').length;
      const extraCount = matched.filter(q => q.source === 'extra').length;
      const latestSaved = appState.savedSets.find(s => s.sectionId === sec.id);

      const badgeText = getSectionBadge(sec);
      const isMustKnowCard = Boolean(badgeText);
      const card = document.createElement('div');
      card.className = `bg-white rounded-2xl border p-4 shadow-subtle hover:shadow-sm transition flex flex-col justify-between gap-3 ${isMustKnowCard ? 'border-amber-300 ring-1 ring-amber-200/70' : 'border-slate-200 hover:border-blue-300'}`;
      card.innerHTML = `
        <div class="space-y-2">
          ${badgeText ? `
            <div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
              ${esc(badgeText)}
            </div>
          ` : ''}
          <div class="flex items-start gap-3">
            <div class="w-11 h-11 rounded-xl border flex items-center justify-center text-xl shrink-0 ${accentStyles[sec.accent] || accentStyles.blue}">
              ${esc(sec.icon)}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-extrabold text-slate-900 text-sm sm:text-base truncate">${esc(getSectionTitle(sec))}</h3>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 shrink-0">${matched.length} ${tr('Qs', 'प्रश्न')}</span>
              </div>
              <div class="text-xs font-semibold text-blue-700">${esc(getSectionSub(sec))}</div>
              <p class="text-[11px] text-slate-500 mt-1 line-clamp-2">${esc(getSectionDesc(sec))}</p>
            </div>
          </div>
        </div>
        <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700">${tr('Classroom', 'क्लासरूम')}: ${classCount}</span>
            <span class="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700">${tr('Extra', 'एक्स्ट्रा')}: ${extraCount}</span>
            ${latestSaved ? `<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">${tr('Last', 'पिछला')}: ${latestSaved.accuracy}%</span>` : ''}
          </div>
          <button type="button" data-start-section="${esc(sec.id)}" ${matched.length === 0 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-bold transition shrink-0 ${matched.length === 0 ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-subtle'}">
            ${tr('Practice →', 'अभ्यास →')}
          </button>
        </div>
      `;
      grid.appendChild(card);
    });

    const preview = el('homeSavedPreview');
    if (appState.savedSets.length === 0) {
      preview.innerHTML = `
        <div class="text-center py-5 px-3 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
          ${esc(tr(
            'No saved sets yet. Complete any section above and it will auto-save right here!',
            'अभी कोई सेट सेव नहीं हुआ है। ऊपर से कोई भी सेक्शन चुनकर प्रैक्टिस पूरी करें—वह ऑटोमैटिक यहाँ सेव हो जाएगा!'
          ))}
        </div>
      `;
    } else {
      preview.innerHTML = appState.savedSets.slice(0, 3).map(s => renderSavedSetCardHtml(s)).join('');
    }
  }

  function renderSavedSetCardHtml(s) {
    const rating = getSetRating(s.accuracy, s.bestStreak);
    const hasTime = typeof s.totalTimeSec === 'number' && s.totalTimeSec > 0;
    return `
      <div class="bg-slate-50/80 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-bold text-slate-900 text-sm">${esc(getSessionDisplayTitle(s))}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${rating.cls}">${esc(getPraiseText(rating))}</span>
          </div>
          <div class="text-[11px] text-slate-500 mt-0.5">
            ${esc(tr('Score', 'स्कोर'))}: <strong class="text-slate-800">${s.correct}/${s.total}</strong> (${s.accuracy}%) • ${esc(tr('Best Streak', 'बेस्ट स्ट्रीक'))}: <strong class="text-amber-700">${s.bestStreak} 🔥</strong>${hasTime ? ` • ⏱ <strong class="text-blue-700">${formatTimeShort(s.totalTimeSec)}</strong>` : ''} • ${esc(formatDateShort(s.completedAt))}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-scoreboard-set="${esc(s.id)}" class="px-3 py-1.5 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-xs font-bold text-blue-700">
            ${esc(tr('⏱ Scoreboard', '⏱ स्कोरबोर्ड'))}
          </button>
          <button type="button" data-review-set="${esc(s.id)}" class="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 text-xs font-bold text-slate-700">
            ${esc(tr('Solutions', 'हल देखें'))}
          </button>
          <button type="button" data-repractice-set="${esc(s.id)}" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
            ${esc(tr('🔀 Re-Practice', '🔀 फिर अभ्यास'))}
          </button>
          <button type="button" data-delete-set="${esc(s.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50" title="Delete Set" aria-label="Delete Set">
            🗑️
          </button>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // PRACTICE ENGINE
  // =========================================================================
  function startSectionPractice(sectionId, customQuestionIds = null, customTitle = null) {
    const sec = dataRef().SECTIONS.find(s => s.id === sectionId);
    let pool = [];
    if (customQuestionIds && customQuestionIds.length > 0) {
      pool = customQuestionIds.map(id => getQuestionById(id)).filter(Boolean);
    } else {
      pool = getFilteredQuestionsForSection(sectionId);
    }

    if (pool.length === 0) {
      showToast(tr('No questions match this filter. Try changing filters.', 'इस फ़िल्टर में कोई प्रश्न उपलब्ध नहीं है। फ़िल्टर बदलें।'), 'error');
      return;
    }

    const shuffledQs = shuffleArray(pool);
    const shuffledOptionsMap = {};
    shuffledQs.forEach(q => {
      shuffledOptionsMap[q.id] = shuffleArray(q.options);
    });

    appState.activeSession = {
      sectionId,
      sectionTitle: customTitle || (sec ? `${sec.titleEn} • ${sec.titleHi}` : 'Practice Set'),
      questionIds: shuffledQs.map(q => q.id),
      shuffledOptionsMap,
      currentIndex: 0,
      answers: {},
      draftInputs: {},
      questionTimes: {},
      sessionStreak: 0,
      sessionBestStreak: 0,
      startedAt: Date.now()
    };
    saveState();
    showToast(tr('Questions shuffled randomly! 🔀', 'प्रश्न रैंडम ऑर्डर में सेट हो गए हैं! 🔀'), 'info');
    switchView('practice');
  }

  function renderPracticeQuestion() {
    const s = appState.activeSession;
    if (!s || !s.questionIds.length) {
      switchView('home');
      return;
    }

    const qId = s.questionIds[s.currentIndex];
    const q = getQuestionById(qId);
    if (!q) return;

    const ansRecord = s.answers[qId] || null;
    const total = s.questionIds.length;
    const answeredCount = Object.keys(s.answers).length;
    const correctCount = Object.values(s.answers).filter(a => a.isCorrect).length;
    const wrongCount = Object.values(s.answers).filter(a => a.userAnswer !== null && !a.isCorrect).length;

    el('practiceSectionTitle').textContent = getSessionDisplayTitle(s);
    el('practiceProgressText').textContent = tr(
      `Question ${s.currentIndex + 1} of ${total} • ${answeredCount} Attempted`,
      `प्रश्न ${s.currentIndex + 1} / ${total} • ${answeredCount} हल किए`
    );
    el('practiceProgressBar').style.width = `${Math.round(((s.currentIndex + 1) / total) * 100)}%`;
    el('practiceScoreChip').textContent = `✓ ${correctCount}`;
    el('practiceWrongChip').textContent = `✗ ${wrongCount}`;

    const praise = getStreakPraise(s.sessionStreak);
    const praiseTxt = getPraiseText(praise);
    el('practiceStreakNum').textContent = String(s.sessionStreak);
    el('practiceStreakLabel').textContent = praiseTxt ? `• ${praiseTxt}` : '';
    el('practiceStreakBanner').className = `px-3 py-1 rounded-lg border font-bold flex items-center gap-1.5 ${praise.color}`;

    const srcBadge = el('qSourceBadge');
    if (q.source === 'classroom') {
      srcBadge.textContent = tr(`📘 Classroom Question (PDF #${q.pdfNo})`, `📘 क्लासरूम प्रश्न (PDF #${q.pdfNo})`);
      srcBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200';
    } else {
      srcBadge.textContent = tr('✨ Extra Question', '✨ एक्स्ट्रा प्रश्न');
      srcBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200';
    }

    const mustKnowBadge = el('qMustKnowBadge');
    if (q.mustKnow) {
      mustKnowBadge.textContent = tr('⭐ Must Know • Important', '⭐ सबसे ज़रूरी • महत्वपूर्ण', ' | ');
      mustKnowBadge.classList.remove('hidden');
    } else {
      mustKnowBadge.classList.add('hidden');
    }

    const lvlBadge = el('qLevelBadge');
    const lvlColors = {
      Easy: 'bg-emerald-100 text-emerald-800',
      Medium: 'bg-amber-100 text-amber-800',
      Hard: 'bg-rose-100 text-rose-800'
    };
    lvlBadge.textContent = getLevelLabel(q.level);
    lvlBadge.className = `px-2.5 py-1 rounded-full text-[11px] font-bold ${lvlColors[q.level] || 'bg-slate-100 text-slate-700'}`;

    el('qTypeBadge').textContent = getCategoryLabel(q.categories[0]);

    el('toggleModeInPracticeBtn').textContent = appState.filters.mode === 'mcq'
      ? tr('⌨️ Type Mode', '⌨️ टाइप मोड')
      : tr('🔘 MCQ Mode', '🔘 MCQ मोड');

    el('qInstruction').textContent = q.isWrongNumber
      ? tr('Find the Wrong Number in the given series:', 'दी गई श्रृंखला में गलत संख्या पहचानें:')
      : tr('Find the Missing / Next Term in the given series:', 'दी गई श्रृंखला में अगला / लुप्त पद ज्ञात करें:');
    el('qSeriesDisplay').innerHTML = formatSeriesHtml(q.series);

    const mcqArea = el('mcqOptionsArea');
    const typeArea = el('typeAnswerArea');
    const typeInput = el('typeAnswerInput');
    const submitTypeBtn = el('submitTypeAnswerBtn');

    if (appState.filters.mode === 'mcq') {
      mcqArea.classList.remove('hidden');
      typeArea.classList.add('hidden');
      const opts = s.shuffledOptionsMap[qId] || q.options;
      const letters = ['A', 'B', 'C', 'D'];
      mcqArea.innerHTML = opts.map((opt, idx) => {
        let btnCls = 'bg-white border-slate-200 text-slate-900 hover:border-blue-400 hover:bg-blue-50/50';
        if (ansRecord) {
          const isCorrectOpt = normalizeAns(opt) === normalizeAns(q.answer);
          const isUserPicked = ansRecord.userAnswer !== null && normalizeAns(opt) === normalizeAns(ansRecord.userAnswer);
          if (isCorrectOpt) btnCls = 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-2 ring-emerald-200';
          else if (isUserPicked && !ansRecord.isCorrect) btnCls = 'bg-rose-50 border-rose-500 text-rose-900 ring-2 ring-rose-200';
          else btnCls = 'bg-slate-50 border-slate-200 text-slate-400';
        }
        return `
          <button type="button" data-mcq-opt="${esc(opt)}" ${ansRecord ? 'disabled' : ''} class="min-h-[52px] px-3.5 py-3 rounded-xl border-2 font-bold text-base sm:text-lg flex items-center gap-2.5 transition text-left ${btnCls}">
            <span class="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 text-xs font-extrabold flex items-center justify-center shrink-0">${letters[idx] || idx + 1}</span>
            <span class="truncate">${esc(opt)}</span>
          </button>
        `;
      }).join('');
    } else {
      mcqArea.classList.add('hidden');
      typeArea.classList.remove('hidden');
      const draftVal = s.draftInputs && typeof s.draftInputs[qId] === 'string' ? s.draftInputs[qId] : '';
      typeInput.value = ansRecord && ansRecord.userAnswer ? ansRecord.userAnswer : draftVal;
      typeInput.disabled = Boolean(ansRecord);
      submitTypeBtn.disabled = Boolean(ansRecord);
      submitTypeBtn.classList.toggle('opacity-50', Boolean(ansRecord));
    }

    const feedbackBox = el('answerFeedbackBox');
    const solBox = el('detailedSolutionBox');
    const showSolBtn = el('showSolBtn');

    if (ansRecord) {
      const qTimeSec = Number((s.questionTimes && s.questionTimes[qId]) || 0);
      const timeTag = qTimeSec > 0
        ? ` • ⏱ ${tr(`${formatTimeShort(qTimeSec)}`, `${formatTimeShort(qTimeSec)}`)}`
        : '';
      feedbackBox.classList.remove('hidden');
      if (ansRecord.userAnswer === null) {
        feedbackBox.className = 'rounded-xl p-3.5 border text-sm font-semibold bg-slate-50 border-slate-200 text-slate-700';
        feedbackBox.textContent = tr(
          `👀 Solution Revealed${timeTag} — review the full explanation below.`,
          `👀 हल दिखाया गया${timeTag} — नीचे पूरा हल ध्यान से समझें।`
        );
      } else if (ansRecord.isCorrect) {
        const stPraise = getPraiseText(getStreakPraise(s.sessionStreak));
        feedbackBox.className = 'rounded-xl p-3.5 border text-sm font-bold bg-emerald-50 border-emerald-300 text-emerald-900';
        feedbackBox.textContent = tr(
          `✅ Correct Answer! ${stPraise} — Streak: ${s.sessionStreak} 🔥${timeTag}`,
          `✅ सही उत्तर! ${stPraise} — स्ट्रीक: ${s.sessionStreak} 🔥${timeTag}`
        );
      } else {
        feedbackBox.className = 'rounded-xl p-3.5 border text-sm font-bold bg-rose-50 border-rose-300 text-rose-900';
        feedbackBox.textContent = tr(
          `❌ Wrong Answer (You picked: ${ansRecord.userAnswer}). Correct: ${q.answer}${q.isWrongNumber ? ` (Should be ${q.correctReplacement})` : ''}${timeTag}`,
          `❌ गलत उत्तर (आपने चुना: ${ansRecord.userAnswer})। सही उत्तर: ${q.answer}${q.isWrongNumber ? ` (सही संख्या ${q.correctReplacement} होनी चाहिए)` : ''}${timeTag}`
        );
      }

      solBox.classList.remove('hidden');
      el('solFinalAnswerBadge').textContent = q.isWrongNumber
        ? tr(`Wrong: ${q.answer} | Right: ${q.correctReplacement}`, `गलत: ${q.answer} | सही: ${q.correctReplacement}`)
        : tr(`Answer: ${q.answer}`, `उत्तर: ${q.answer}`);
      el('solPatternText').textContent = getQuestionPattern(q);
      el('solStepsList').innerHTML = getQuestionSteps(q)
        .map(st => `<li class="flex items-start gap-2"><span class="text-indigo-500 font-bold">•</span><span>${esc(st)}</span></li>`)
        .join('');
      el('solTipText').textContent = getQuestionTip(q);
      showSolBtn.classList.add('hidden');
    } else {
      feedbackBox.classList.add('hidden');
      solBox.classList.add('hidden');
      showSolBtn.classList.remove('hidden');
    }

    el('prevQBtn').disabled = s.currentIndex === 0;
    const nextBtn = el('nextQBtn');
    if (s.currentIndex === total - 1) {
      nextBtn.textContent = tr('Finish & Save Set ✓', 'समाप्त व सेव करें ✓');
      nextBtn.className = 'px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-subtle';
    } else {
      nextBtn.textContent = tr('Next →', 'अगला →');
      nextBtn.className = 'px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-subtle';
    }

    const palette = el('questionPalette');
    palette.innerHTML = s.questionIds.map((id, idx) => {
      const rec = s.answers[id];
      let cls = 'bg-slate-100 text-slate-600 border-slate-200';
      if (rec) {
        if (rec.userAnswer === null) cls = 'bg-indigo-100 text-indigo-700 border-indigo-200';
        else if (rec.isCorrect) cls = 'bg-emerald-500 text-white border-emerald-600';
        else cls = 'bg-rose-500 text-white border-rose-600';
      }
      const ring = idx === s.currentIndex ? 'ring-2 ring-blue-500 ring-offset-1' : '';
      return `<button type="button" data-jump-q="${idx}" class="w-8 h-8 rounded-lg border text-xs font-bold transition ${cls} ${ring}">${idx + 1}</button>`;
    }).join('');

    updateHeader();
    syncQuestionTimer();
  }

  function submitAnswer(rawValue) {
    const s = appState.activeSession;
    if (!s) return;
    const qId = s.questionIds[s.currentIndex];
    if (s.answers[qId]) return;

    commitActiveTimer();
    stopTimerInterval();

    const q = getQuestionById(qId);
    const isCorrect = checkUserAnswer(q, rawValue);

    s.answers[qId] = { userAnswer: String(rawValue).trim(), isCorrect, revealed: true };
    if (s.draftInputs && Object.prototype.hasOwnProperty.call(s.draftInputs, qId)) {
      delete s.draftInputs[qId];
    }

    appState.stats.totalSolved += 1;
    if (isCorrect) {
      appState.stats.totalCorrect += 1;
      appState.stats.currentStreak += 1;
      if (appState.stats.currentStreak > appState.stats.bestStreak) {
        appState.stats.bestStreak = appState.stats.currentStreak;
      }
      s.sessionStreak += 1;
      if (s.sessionStreak > s.sessionBestStreak) {
        s.sessionBestStreak = s.sessionStreak;
      }
      const praise = getPraiseText(getStreakPraise(s.sessionStreak));
      if (s.sessionStreak >= 3) {
        showToast(tr(`🔥 ${s.sessionStreak} Streak — ${praise}`, `🔥 ${s.sessionStreak} स्ट्रीक — ${praise}`), 'streak');
      }
    } else {
      appState.stats.currentStreak = 0;
      s.sessionStreak = 0;
    }

    saveState();
    if (window.TrishaktiLive) {
      window.TrishaktiLive.syncChapterStats({
        totalSolved: appState.stats.totalSolved,
        totalCorrect: appState.stats.totalCorrect,
        bestStreak: appState.stats.bestStreak,
        savedSetsCount: appState.savedSets.length,
        sectionStats: computeSectionStats()
      });
    }
    renderPracticeQuestion();
  }

  function revealCurrentSolution() {
    const s = appState.activeSession;
    if (!s) return;
    const qId = s.questionIds[s.currentIndex];
    if (s.answers[qId]) return;
    commitActiveTimer();
    stopTimerInterval();
    s.answers[qId] = { userAnswer: null, isCorrect: false, revealed: true };
    s.sessionStreak = 0;
    appState.stats.currentStreak = 0;
    saveState();
    if (window.TrishaktiLive) {
      window.TrishaktiLive.syncChapterStats({
        totalSolved: appState.stats.totalSolved,
        totalCorrect: appState.stats.totalCorrect,
        bestStreak: appState.stats.bestStreak,
        savedSetsCount: appState.savedSets.length,
        sectionStats: computeSectionStats()
      });
    }
    renderPracticeQuestion();
  }

  function buildScoreboardStats(saved) {
    const qTimes = saved.questionTimes && typeof saved.questionTimes === 'object' ? saved.questionTimes : {};
    const rows = saved.questionIds.map((qId, idx) => {
      const q = getQuestionById(qId);
      const rec = saved.answers ? saved.answers[qId] : null;
      const catKey = q && q.categories && q.categories[0] ? q.categories[0] : 'basic';
      const timeSec = Math.max(0, Number(qTimes[qId]) || 0);
      let status = 'skipped';
      if (rec) {
        if (rec.userAnswer === null) status = 'revealed';
        else if (rec.isCorrect) status = 'correct';
        else status = 'wrong';
      }
      return { idx: idx + 1, qId, q, catKey, status, timeSec, rec };
    });

    const totalTimeSec = typeof saved.totalTimeSec === 'number'
      ? saved.totalTimeSec
      : rows.reduce((sum, r) => sum + r.timeSec, 0);

    const timedAttempted = rows.filter(r => r.status === 'correct' || r.status === 'wrong');
    const avgSec = timedAttempted.length > 0
      ? timedAttempted.reduce((sum, r) => sum + r.timeSec, 0) / timedAttempted.length
      : (rows.length > 0 ? totalTimeSec / rows.length : 0);

    const sortedByTime = timedAttempted.filter(r => r.timeSec > 0).sort((a, b) => a.timeSec - b.timeSec);
    const fastest = sortedByTime.length > 0 ? sortedByTime[0] : null;
    const slowest = sortedByTime.length > 0 ? sortedByTime[sortedByTime.length - 1] : null;
    const maxRowSec = rows.reduce((m, r) => Math.max(m, r.timeSec), 1);

    // Group by section/category
    const secOrder = dataRef().SECTIONS.filter(s => s.id !== 'all_mixed').map(s => s.id);
    const secMap = {};
    rows.forEach(r => {
      if (!secMap[r.catKey]) {
        secMap[r.catKey] = { catKey: r.catKey, count: 0, correct: 0, totalSec: 0 };
      }
      secMap[r.catKey].count += 1;
      if (r.status === 'correct') secMap[r.catKey].correct += 1;
      secMap[r.catKey].totalSec += r.timeSec;
    });
    const sections = Object.values(secMap).sort((a, b) => {
      const ia = secOrder.indexOf(a.catKey);
      const ib = secOrder.indexOf(b.catKey);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const maxSecTime = sections.reduce((m, s) => Math.max(m, s.totalSec), 1);

    return { rows, totalTimeSec, avgSec, fastest, slowest, maxRowSec, sections, maxSecTime };
  }

  function refreshSummaryLanguage() {
    const saved = appState.savedSets.find(s => s.id === activeReviewSetId);
    if (!saved) return;
    const rating = getSetRating(saved.accuracy, saved.bestStreak);
    const stats = buildScoreboardStats(saved);

    el('summaryEmoji').textContent = rating.emoji;
    const badge = el('summaryRatingBadge');
    badge.textContent = getPraiseText(rating);
    badge.className = `inline-block px-4 py-1 rounded-full text-sm font-extrabold mb-2 ${rating.cls}`;
    el('summaryTitle').textContent = `${getSessionDisplayTitle(saved)} — ${tr('Scoreboard', 'स्कोरबोर्ड')}`;
    el('summaryScore').textContent = `${saved.correct}/${saved.total}`;
    el('summaryAccuracy').textContent = `${saved.accuracy}%`;
    el('summaryBestStreak').textContent = `${saved.bestStreak} 🔥`;
    el('summaryTotalTime').textContent = formatTimeMMSS(stats.totalTimeSec);

    // Speed Highlights strip
    const highlights = el('summarySpeedHighlights');
    if (highlights) {
      const fastText = stats.fastest
        ? `Q${stats.fastest.idx} • ${formatTimeShort(stats.fastest.timeSec)}`
        : '—';
      const slowText = stats.slowest
        ? `Q${stats.slowest.idx} • ${formatTimeShort(stats.slowest.timeSec)}`
        : '—';
      const avgText = stats.totalTimeSec > 0 ? formatTimeShort(stats.avgSec) : '—';
      highlights.innerHTML = `
        <div class="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span class="font-bold text-emerald-800">${esc(tr('⚡ Fastest', '⚡ सबसे तेज़'))}</span>
          <span class="font-extrabold text-emerald-900 tabular-nums">${esc(fastText)}</span>
        </div>
        <div class="rounded-xl bg-rose-50/80 border border-rose-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span class="font-bold text-rose-800">${esc(tr('🐢 Slowest', '🐢 सबसे ज़्यादा समय'))}</span>
          <span class="font-extrabold text-rose-900 tabular-nums">${esc(slowText)}</span>
        </div>
        <div class="rounded-xl bg-indigo-50/80 border border-indigo-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span class="font-bold text-indigo-800">${esc(tr('📊 Avg / Q', '📊 औसत / प्रश्न'))}</span>
          <span class="font-extrabold text-indigo-900 tabular-nums">${esc(avgText)}</span>
        </div>
      `;
    }

    // Section-wise Time Breakdown
    const secWrap = el('summarySectionBreakdown');
    if (secWrap) {
      secWrap.innerHTML = stats.sections.map(sec => {
        const pct = stats.totalTimeSec > 0 ? Math.round((sec.totalSec / stats.totalTimeSec) * 100) : 0;
        const barWidth = stats.maxSecTime > 0 ? Math.max(sec.totalSec > 0 ? 4 : 0, Math.round((sec.totalSec / stats.maxSecTime) * 100)) : 0;
        const avgSec = sec.count > 0 ? sec.totalSec / sec.count : 0;
        const acc = sec.count > 0 ? Math.round((sec.correct / sec.count) * 100) : 0;
        return `
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="font-extrabold text-slate-900">${esc(getCategoryLabel(sec.catKey))}</span>
                <span class="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-600">${sec.correct}/${sec.count} (${acc}%)</span>
              </div>
              <div class="flex items-center gap-2 shrink-0 tabular-nums">
                <span class="text-[11px] font-semibold text-slate-500">${esc(tr('Avg', 'औसत'))}: ${formatTimeShort(avgSec)}</span>
                <span class="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-extrabold text-[11px]">⏱ ${formatTimeShort(sec.totalSec)}${stats.totalTimeSec > 0 ? ` (${pct}%)` : ''}</span>
              </div>
            </div>
            <div class="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
              <div class="h-full rounded-full bg-blue-600 transition-all duration-300" style="width: ${barWidth}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    // Question-by-Question Scoreboard Table
    const board = el('summaryScoreboardList');
    if (board) {
      board.innerHTML = `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <th class="py-2 pr-2 font-bold">#</th>
              <th class="py-2 pr-2 font-bold">${esc(tr('Question', 'प्रश्न'))}</th>
              <th class="py-2 pr-2 font-bold hidden sm:table-cell">${esc(tr('Topic', 'टॉपिक'))}</th>
              <th class="py-2 pr-2 font-bold">${esc(tr('Status', 'स्थिति'))}</th>
              <th class="py-2 font-bold text-right">${esc(tr('Time Taken', 'लगा समय'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${stats.rows.map(r => {
              const barPct = stats.maxRowSec > 0 ? Math.max(r.timeSec > 0 ? 6 : 0, Math.round((r.timeSec / stats.maxRowSec) * 100)) : 0;
              const statusHtml = r.status === 'correct'
                ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">✓ ${esc(tr('Correct', 'सही'))}</span>`
                : r.status === 'wrong'
                  ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">✗ ${esc(tr('Wrong', 'गलत'))}</span>`
                  : r.status === 'revealed'
                    ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">👀 ${esc(tr('Viewed', 'देखा'))}</span>`
                    : `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">— ${esc(tr('Skipped', 'छोड़ा'))}</span>`;
              const barColor = r.timeSec < 30 ? 'bg-emerald-500' : r.timeSec < 60 ? 'bg-amber-500' : 'bg-rose-500';
              const qLabel = r.q ? r.q.series : r.qId;
              return `
                <tr class="hover:bg-slate-50/70">
                  <td class="py-2.5 pr-2 font-extrabold text-slate-400 align-middle">${r.idx}</td>
                  <td class="py-2.5 pr-2 align-middle">
                    <div class="font-bold text-slate-900 series-display max-w-[180px] sm:max-w-[260px] truncate">${esc(qLabel)}</div>
                    <div class="text-[10px] text-slate-500 sm:hidden">${esc(getCategoryLabel(r.catKey))}</div>
                  </td>
                  <td class="py-2.5 pr-2 text-slate-600 font-semibold hidden sm:table-cell align-middle">${esc(getCategoryLabel(r.catKey))}</td>
                  <td class="py-2.5 pr-2 align-middle">${statusHtml}</td>
                  <td class="py-2.5 text-right align-middle min-w-[96px]">
                    <div class="font-extrabold text-slate-900 tabular-nums">⏱ ${r.timeSec > 0 ? formatTimeShort(r.timeSec) : '0s'}</div>
                    <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                      <div class="h-full rounded-full ${barColor}" style="width: ${barPct}%"></div>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
    }
  }

  function finishAndSaveActiveSet() {
    const s = appState.activeSession;
    if (!s) return;

    commitActiveTimer();
    stopTimerInterval();

    const total = s.questionIds.length;
    const answeredEntries = Object.values(s.answers);
    const attempted = answeredEntries.filter(a => a.userAnswer !== null).length;
    const correct = answeredEntries.filter(a => a.isCorrect).length;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const rating = getSetRating(accuracy, s.sessionBestStreak);
    const questionTimes = { ...(s.questionTimes || {}) };
    const totalTimeSec = Number(getTotalSessionSeconds(s, false).toFixed(2));

    const savedRecord = {
      id: 'SET_' + Date.now(),
      sectionId: s.sectionId,
      sectionTitle: s.sectionTitle,
      completedAt: Date.now(),
      total,
      attempted,
      correct,
      accuracy,
      bestStreak: s.sessionBestStreak,
      totalTimeSec,
      questionTimes,
      rating: rating.en,
      questionIds: [...s.questionIds],
      answers: { ...s.answers }
    };

    appState.savedSets.unshift(savedRecord);
    if (appState.savedSets.length > 40) appState.savedSets = appState.savedSets.slice(0, 40);
    appState.activeSession = null;
    saveState();
    if (window.TrishaktiLive) {
      window.TrishaktiLive.syncChapterStats({
        totalSolved: appState.stats.totalSolved,
        totalCorrect: appState.stats.totalCorrect,
        bestStreak: appState.stats.bestStreak,
        savedSetsCount: appState.savedSets.length,
        sectionStats: computeSectionStats()
      });
      window.TrishaktiLive.recordCompletedSet(savedRecord);
    }

    activeReviewSetId = savedRecord.id;
    refreshSummaryLanguage();
    showToast(tr('Set saved to "Saved Sets"! ✅', 'सेट "सेव्ड सेट्स" में सेव हो गया! ✅'), 'success');
    switchView('summary');
  }

  // =========================================================================
  // SAVED SETS & REVIEW
  // =========================================================================
  function renderSavedSetsPage() {
    const list = el('savedSetsList');
    if (appState.savedSets.length === 0) {
      list.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
          <div class="text-3xl">📂</div>
          <div class="font-bold text-slate-800">${esc(tr('No Saved Sets Yet', 'कोई सेव्ड सेट नहीं है'))}</div>
          <p class="text-xs text-slate-500">${esc(tr(
            'When you complete any practice set, it saves here with score and detailed solutions.',
            'जब आप कोई भी प्रैक्टिस सेट पूरा करेंगे, तो वह स्कोर और विस्तृत हल के साथ यहाँ सेव हो जाएगा।'
          ))}</p>
        </div>
      `;
      return;
    }
    list.innerHTML = appState.savedSets.map(s => `
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-subtle">
        ${renderSavedSetCardHtml(s)}
      </div>
    `).join('');
  }

  function openSavedSetReview(setId) {
    activeReviewSetId = setId;
    switchView('review');
  }

  function renderReviewPage() {
    const saved = appState.savedSets.find(s => s.id === activeReviewSetId);
    if (!saved) {
      switchView('saved');
      return;
    }

    const hasTime = typeof saved.totalTimeSec === 'number' && saved.totalTimeSec > 0;
    el('reviewSetTitle').textContent = getSessionDisplayTitle(saved);
    el('reviewSetMeta').textContent =
      `${tr('Score', 'स्कोर')}: ${saved.correct}/${saved.total} (${saved.accuracy}%) • ${tr('Best Streak', 'बेस्ट स्ट्रीक')}: ${saved.bestStreak} 🔥${hasTime ? ` • ⏱ ${formatTimeMMSS(saved.totalTimeSec)}` : ''} • ${formatDateShort(saved.completedAt)}`;

    const list = el('reviewQuestionsList');
    list.innerHTML = saved.questionIds.map((qId, idx) => {
      const q = getQuestionById(qId);
      if (!q) return '';
      const rec = saved.answers[qId];
      const qSec = saved.questionTimes && typeof saved.questionTimes[qId] === 'number' ? saved.questionTimes[qId] : 0;
      const timePill = qSec > 0
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 tabular-nums">⏱ ${formatTimeShort(qSec)}</span>`
        : '';
      let statusPill = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">${esc(tr('Skipped', 'छोड़ा'))}</span>`;
      if (rec && rec.userAnswer !== null) {
        statusPill = rec.isCorrect
          ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">✓ ${esc(tr(`Correct (${rec.userAnswer})`, `सही (${rec.userAnswer})`))}</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">✗ ${esc(tr(`Your Ans: ${rec.userAnswer}`, `आपका उत्तर: ${rec.userAnswer}`))}</span>`;
      }
      const srcPill = q.source === 'classroom'
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">${esc(tr(`Classroom (PDF #${q.pdfNo})`, `क्लासरूम (PDF #${q.pdfNo})`))}</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">${esc(tr('Extra Question', 'एक्स्ट्रा प्रश्न'))}</span>`;
      const mkPill = q.mustKnow
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">${esc(tr('⭐ Must Know', '⭐ महत्वपूर्ण'))}</span>`
        : '';

      return `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-subtle space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs font-extrabold text-slate-400">#${idx + 1}</span>
              ${srcPill}
              ${mkPill}
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${esc(getLevelLabel(q.level))}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${timePill}
              ${statusPill}
            </div>
          </div>
          <div class="series-display text-lg font-extrabold text-slate-900 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-100">
            ${formatSeriesHtml(q.series)}
          </div>
          <div class="text-xs sm:text-sm bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 space-y-1.5">
            <div class="font-bold text-indigo-950">${esc(tr('Pattern', 'नियम'))}: ${esc(getQuestionPattern(q))}</div>
            <ul class="space-y-1 text-slate-700">
              ${getQuestionSteps(q).map(st => `<li>• ${esc(st)}</li>`).join('')}
            </ul>
            <div class="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-100">
              <span class="text-xs text-amber-800 font-medium">💡 ${esc(getQuestionTip(q))}</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-extrabold shrink-0">
                ${q.isWrongNumber
                  ? esc(tr(`Wrong: ${q.answer} (Right: ${q.correctReplacement})`, `गलत: ${q.answer} (सही: ${q.correctReplacement})`))
                  : esc(tr(`Ans: ${q.answer}`, `उत्तर: ${q.answer}`))}
              </span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // EVENTS
  // =========================================================================
  function bindEvents() {
    listen(el('nsLivePill'), 'click', () => {
      const m = el('nsLiveModal');
      if (!m) return;
      m.classList.remove('hidden');
      m.classList.add('flex');
      if (window.TrishaktiLive) renderNsLiveUi(window.TrishaktiLive.getOnlineStudents());
    });
    listen(el('nsLiveModalCloseBtn'), 'click', () => {
      const m = el('nsLiveModal');
      if (!m) return;
      m.classList.add('hidden');
      m.classList.remove('flex');
    });
    listen(el('nsLiveModal'), 'click', e => {
      if (e.target === el('nsLiveModal')) {
        el('nsLiveModal').classList.add('hidden');
        el('nsLiveModal').classList.remove('flex');
      }
    });

    listen(el('nsBackChaptersBtn'), 'click', () => {
      if (typeof onExitCallback === 'function') onExitCallback();
    });

    listen(el('brandHomeBtn'), 'click', () => switchView('home'));
    listen(el('navHomeBtn'), 'click', () => switchView('home'));
    listen(el('navPracticeBtn'), 'click', () => {
      if (appState.activeSession) switchView('practice');
    });
    listen(el('navSavedBtn'), 'click', () => switchView('saved'));
    listen(el('homeViewAllSavedBtn'), 'click', () => switchView('saved'));
    listen(el('savedBackHomeBtn'), 'click', () => switchView('home'));

    listen(el('resumeSessionBtn'), 'click', () => switchView('practice'));
    listen(el('discardSessionBtn'), 'click', () => {
      openConfirmModal(
        tr('Discard Active Session?', 'अधूरा सेशन हटाएँ?'),
        tr('Do you want to remove the unfinished practice session?', 'क्या आप अभी चल रहे अधूरे सेट को हटाना चाहते हैं?'),
        () => {
          appState.activeSession = null;
          saveState();
          renderHome();
          updateHeader();
          showToast(tr('Unfinished session discarded.', 'अधूरा सेशन हटा दिया गया।'), 'info');
        }
      );
    });

    listen(el('sourceFilterGroup'), 'click', e => {
      const btn = e.target.closest('.source-btn');
      if (!btn) return;
      appState.filters.source = btn.dataset.source;
      saveState();
      renderHome();
    });

    listen(el('levelFilterGroup'), 'click', e => {
      const btn = e.target.closest('.level-btn');
      if (!btn) return;
      appState.filters.level = btn.dataset.level;
      saveState();
      renderHome();
    });

    listen(el('modeFilterGroup'), 'click', e => {
      const btn = e.target.closest('.mode-btn');
      if (!btn) return;
      appState.filters.mode = btn.dataset.mode;
      saveState();
      renderHome();
    });

    listen(el('sectionsGrid'), 'click', e => {
      const btn = e.target.closest('[data-start-section]');
      if (!btn || btn.disabled) return;
      startSectionPractice(btn.dataset.startSection);
    });

    listen(el('backToSectionsBtn'), 'click', () => switchView('home'));
    listen(el('finishSetEarlyBtn'), 'click', () => finishAndSaveActiveSet());

    listen(el('toggleModeInPracticeBtn'), 'click', () => {
      appState.filters.mode = appState.filters.mode === 'mcq' ? 'type' : 'mcq';
      saveState();
      renderPracticeQuestion();
    });

    listen(el('mcqOptionsArea'), 'click', e => {
      const btn = e.target.closest('[data-mcq-opt]');
      if (!btn || btn.disabled) return;
      submitAnswer(btn.dataset.mcqOpt);
    });

    listen(el('submitTypeAnswerBtn'), 'click', () => {
      const val = el('typeAnswerInput').value.trim();
      if (!val) {
        showToast(tr('Please enter an answer first.', 'कृपया पहले उत्तर लिखें।'), 'error');
        return;
      }
      submitAnswer(val);
    });

    listen(el('typeAnswerInput'), 'input', e => {
      const s = appState.activeSession;
      if (!s) return;
      const qId = s.questionIds[s.currentIndex];
      if (!qId || s.answers[qId]) return;
      if (!s.draftInputs || typeof s.draftInputs !== 'object') s.draftInputs = {};
      s.draftInputs[qId] = e.target.value;
      saveState();
    });

    listen(el('typeAnswerInput'), 'keydown', e => {
      if (e.key === 'Enter') {
        const val = e.target.value.trim();
        if (val) submitAnswer(val);
      }
    });

    listen(el('showSolBtn'), 'click', () => revealCurrentSolution());

    listen(el('prevQBtn'), 'click', () => {
      const s = appState.activeSession;
      if (s && s.currentIndex > 0) {
        commitActiveTimer();
        s.currentIndex -= 1;
        saveState();
        renderPracticeQuestion();
      }
    });

    listen(el('nextQBtn'), 'click', () => {
      const s = appState.activeSession;
      if (!s) return;
      commitActiveTimer();
      if (s.currentIndex < s.questionIds.length - 1) {
        s.currentIndex += 1;
        saveState();
        renderPracticeQuestion();
      } else {
        finishAndSaveActiveSet();
      }
    });

    listen(el('questionPalette'), 'click', e => {
      const btn = e.target.closest('[data-jump-q]');
      if (!btn || !appState.activeSession) return;
      commitActiveTimer();
      appState.activeSession.currentIndex = Number(btn.dataset.jumpQ);
      saveState();
      renderPracticeQuestion();
    });

    listen(el('reshuffleActiveBtn'), 'click', () => {
      const s = appState.activeSession;
      if (!s) return;
      openConfirmModal(
        tr('Re-Shuffle & Restart Set?', 'सेट फिर से शफल करें?'),
        tr(
          'All questions will be arranged in a new random order and this set will restart.',
          'सभी प्रश्न नए रैंडम ऑर्डर में अरेंज हो जाएंगे और इस सेट की प्रैक्टिस नए सिरे से शुरू होगी।'
        ),
        () => startSectionPractice(s.sectionId, s.questionIds, s.sectionTitle)
      );
    });

    listen(el('summaryRepracticeBtn'), 'click', () => {
      const saved = appState.savedSets.find(s => s.id === activeReviewSetId);
      if (saved) startSectionPractice(saved.sectionId, saved.questionIds, saved.sectionTitle);
    });
    listen(el('summaryReviewBtn'), 'click', () => {
      if (activeReviewSetId) openSavedSetReview(activeReviewSetId);
    });
    listen(el('summaryHomeBtn'), 'click', () => switchView('home'));

    // Scoped delegation: Language buttons + Saved Set actions
    listen(mountEl, 'click', e => {
      const langBtn = e.target.closest('[data-lang]');
      if (langBtn) {
        applyLanguage(langBtn.dataset.lang);
        return;
      }
      const scoreboardBtn = e.target.closest('[data-scoreboard-set]');
      if (scoreboardBtn) {
        activeReviewSetId = scoreboardBtn.dataset.scoreboardSet;
        switchView('summary');
        return;
      }
      const reviewBtn = e.target.closest('[data-review-set]');
      if (reviewBtn) {
        openSavedSetReview(reviewBtn.dataset.reviewSet);
        return;
      }
      const repracticeBtn = e.target.closest('[data-repractice-set]');
      if (repracticeBtn) {
        const saved = appState.savedSets.find(s => s.id === repracticeBtn.dataset.repracticeSet);
        if (saved) startSectionPractice(saved.sectionId, saved.questionIds, saved.sectionTitle);
        return;
      }
      const delBtn = e.target.closest('[data-delete-set]');
      if (delBtn) {
        const targetId = delBtn.dataset.deleteSet;
        openConfirmModal(
          tr('Delete Saved Set?', 'सेव्ड सेट हटाएँ?'),
          tr('Do you want to delete this saved set?', 'क्या आप इस सेव्ड सेट को हटाना चाहते हैं?'),
          () => {
            appState.savedSets = appState.savedSets.filter(s => s.id !== targetId);
            saveState();
            if (currentView === 'saved') renderSavedSetsPage();
            if (currentView === 'home') renderHome();
            updateHeader();
            showToast(tr('Saved set deleted.', 'सेव्ड सेट हटा दिया गया।'), 'info');
          }
        );
      }
    });

    listen(el('clearAllSavedBtn'), 'click', () => {
      if (appState.savedSets.length === 0) return;
      openConfirmModal(
        tr('Clear All Saved Sets?', 'सभी सेव्ड सेट हटाएँ?'),
        tr(
          'All saved set history will be removed. Do you want to continue?',
          'सभी सेव्ड सेट्स की हिस्ट्री हट जाएगी। क्या आप जारी रखना चाहते हैं?'
        ),
        () => {
          appState.savedSets = [];
          saveState();
          renderSavedSetsPage();
          updateHeader();
          showToast(tr('All saved sets cleared.', 'सभी सेव्ड सेट हटा दिए गए।'), 'info');
        }
      );
    });

    listen(el('reviewBackBtn'), 'click', () => switchView('saved'));
    listen(el('reviewRepracticeBtn'), 'click', () => {
      const saved = appState.savedSets.find(s => s.id === activeReviewSetId);
      if (saved) startSectionPractice(saved.sectionId, saved.questionIds, saved.sectionTitle);
    });

    listen(el('confirmCancelBtn'), 'click', closeConfirmModal);
    listen(el('confirmOkBtn'), 'click', () => {
      const cb = pendingConfirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });
    listen(el('confirmModal'), 'click', e => {
      if (e.target === el('confirmModal')) closeConfirmModal();
    });
    listen(document, 'keydown', e => {
      if (e.key === 'Escape' && el('confirmModal') && !el('confirmModal').classList.contains('hidden')) {
        closeConfirmModal();
      }
    });

    // Guarantee progress, active timer & scroll position flush on refresh / tab hide / app switch
    const flushNow = () => {
      commitActiveTimer();
      persistCurrentScroll();
      saveState();
    };
    listen(window, 'beforeunload', flushNow);
    listen(window, 'pagehide', flushNow);
    listen(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        stopTimerInterval();
        flushNow();
      } else if (currentView === 'practice') {
        syncQuestionTimer();
      }
    });
  }

  // =========================================================================
  // PUBLIC LIFECYCLE
  // =========================================================================
  function mount(container, options = {}) {
    unmount();
    mountEl = container;
    currentUser = options.user || null;
    const isRestore = Boolean(options.isRestore);
    onExitCallback = options.onExitToChapters || null;
    onProgressCallback = options.onProgressChange || null;

    mountEl.innerHTML = getTemplateHtml();
    loadState();
    bindEvents();

    // Restore the exact view the student was on before refresh!
    let targetView = appState.lastView || 'home';
    const hasSession = Boolean(appState.activeSession && appState.activeSession.questionIds && appState.activeSession.questionIds.length > 0);
    const hasReviewSet = Boolean(activeReviewSetId && appState.savedSets.some(s => s.id === activeReviewSetId));

    if (targetView === 'practice' && !hasSession) targetView = 'home';
    if ((targetView === 'review' || targetView === 'summary') && !hasReviewSet) {
      targetView = appState.savedSets.length > 0 ? 'saved' : 'home';
    }

    // If entering fresh (not refresh restore) and no explicit lastView stored, resume unfinished session
    if (!isRestore && targetView === 'home' && !appState.updatedAt && hasSession) {
      targetView = 'practice';
    }

    switchView(targetView, isRestore);
    if (window.TrishaktiLive) {
      unsubLive = window.TrishaktiLive.subscribeLive(online => renderNsLiveUi(online));
      window.TrishaktiLive.syncChapterStats({
        totalSolved: appState.stats.totalSolved,
        totalCorrect: appState.stats.totalCorrect,
        bestStreak: appState.stats.bestStreak,
        savedSetsCount: appState.savedSets.length,
        sectionStats: computeSectionStats()
      });
    }
    if (isRestore && targetView === 'practice' && hasSession) {
      showToast(tr('Progress restored from browser cache! ✅', 'ब्राउज़र कैश से प्रोग्रेस रीस्टोर हो गई! ✅'), 'info');
    }
  }

  function unmount() {
    commitActiveTimer();
    stopTimerInterval();
    if (typeof unsubLive === 'function') {
      unsubLive();
      unsubLive = null;
    }
    if (mountEl && currentUser) {
      persistCurrentScroll();
      saveState();
    }
    cleanupFns.forEach(fn => {
      try { fn(); } catch (e) {}
    });
    cleanupFns = [];
    pendingConfirmCallback = null;
    if (mountEl) {
      mountEl.innerHTML = '';
    }
    mountEl = null;
  }

  window.SeriesChapter = {
    mount,
    unmount
  };
})();
