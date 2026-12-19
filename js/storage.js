/* ==========================================================================
   TRISHAKTI REASONING — Per-User LocalStorage & Refresh-Safe Persistence
   Saves everything locally in browser cache so refresh / tab reload never
   loses progress, active page, language, filters, draft answers, or scroll.
   ========================================================================== */

(function () {
  'use strict';

  const INTRO_SEEN_KEY = 'trishakti_intro_seen_v1';
  const ROUTE_KEY_PREFIX = 'trishakti_last_route_v1';
  const SCROLL_KEY_PREFIX = 'trishakti_scroll_v1';

  function getUserKey(prefix, uid) {
    return `${prefix}_${uid || 'guest'}`;
  }

  function readLocal(prefix, uid) {
    try {
      const raw = localStorage.getItem(getUserKey(prefix, uid));
      if (raw) return JSON.parse(raw);
      return null;
    } catch (e) {
      return null;
    }
  }

  function writeLocal(prefix, uid, data) {
    try {
      localStorage.setItem(getUserKey(prefix, uid), JSON.stringify(data));
    } catch (e) {
      // Ignore quota / sandbox issues
    }
  }

  function removeLocal(prefix, uid) {
    try {
      localStorage.removeItem(getUserKey(prefix, uid));
    } catch (e) {
      // Ignore storage restrictions
    }
  }

  function hasSeenIntroThisTab() {
    try {
      return sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function markIntroSeenThisTab() {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch (e) {
      // Ignore storage restrictions
    }
  }

  function saveLastRoute(uid, route) {
    writeLocal(ROUTE_KEY_PREFIX, uid, { route: String(route || 'chapters'), savedAt: Date.now() });
  }

  function getLastRoute(uid) {
    const rec = readLocal(ROUTE_KEY_PREFIX, uid);
    return rec && typeof rec.route === 'string' ? rec.route : null;
  }

  function clearLastRoute(uid) {
    removeLocal(ROUTE_KEY_PREFIX, uid);
  }

  function saveScrollPos(uid, pageKey, y) {
    const all = readLocal(SCROLL_KEY_PREFIX, uid) || {};
    all[pageKey] = Math.max(0, Math.round(Number(y) || 0));
    writeLocal(SCROLL_KEY_PREFIX, uid, all);
  }

  function getScrollPos(uid, pageKey) {
    const all = readLocal(SCROLL_KEY_PREFIX, uid);
    return all && typeof all[pageKey] === 'number' ? all[pageKey] : 0;
  }

  function restoreScrollSoon(y) {
    if (!y || y <= 0) return;
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        try {
          window.scrollTo({ top: y, behavior: 'auto' });
        } catch (e) {
          window.scrollTo(0, y);
        }
      }, 40);
    });
  }

  function getChapterSummary(chapter) {
    const user = window.TrishaktiAuth.getUser();
    const uid = user ? user.uid : 'guest';
    if (!chapter || chapter.status !== 'active' || !chapter.storageKeyPrefix) {
      return { totalSolved: 0, totalCorrect: 0, accuracy: 0, bestStreak: 0, savedSetsCount: 0, hasActiveSession: false };
    }
    const data = readLocal(chapter.storageKeyPrefix, uid);
    if (!data || !data.stats) {
      return { totalSolved: 0, totalCorrect: 0, accuracy: 0, bestStreak: 0, savedSetsCount: 0, hasActiveSession: false };
    }
    const solved = Number(data.stats.totalSolved) || 0;
    const correct = Number(data.stats.totalCorrect) || 0;
    const acc = solved > 0 ? Math.round((correct / solved) * 100) : 0;
    return {
      totalSolved: solved,
      totalCorrect: correct,
      accuracy: acc,
      bestStreak: Number(data.stats.bestStreak) || 0,
      savedSetsCount: Array.isArray(data.savedSets) ? data.savedSets.length : 0,
      hasActiveSession: Boolean(data.activeSession && Array.isArray(data.activeSession.questionIds) && data.activeSession.questionIds.length > 0)
    };
  }

  window.TrishaktiStorage = {
    readLocal,
    writeLocal,
    removeLocal,
    hasSeenIntroThisTab,
    markIntroSeenThisTab,
    saveLastRoute,
    getLastRoute,
    clearLastRoute,
    saveScrollPos,
    getScrollPos,
    restoreScrollSoon,
    getChapterSummary
  };
})();
