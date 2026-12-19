/* ==========================================================================
   TRISHAKTI REASONING — Supabase Realtime Live Students & Time Tracking
   Tracks active time on site, current chapter/section, per-section time,
   and syncs live student presence with Supabase.
   Gracefully stays silent/offline-safe if network or SQL setup is pending.
   ========================================================================== */

(function () {
  'use strict';

  const SUPABASE_URL = 'https://zhbcgwzlruhxzjkzdphc.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_FTjdqRrc9ccLJK7QXHDqlw_VS34rD5K';

  const ONLINE_WINDOW_MS = 95000;   // Consider student live if seen in last 95s
  const IDLE_PAUSE_MS = 120000;     // Pause active time after 2 min of no interaction
  const HEARTBEAT_MS = 20000;       // Sync heartbeat every 20s
  const TIME_STORE_PREFIX = 'trishakti_time_v1';

  let sbClient = null;
  let realtimeChannel = null;
  let heartbeatTimer = null;
  let secondTimer = null;
  let initialized = false;

  let activeUser = null;
  let currentView = 'chapters';
  let currentActivity = 'Browsing Chapters';
  let currentSection = null;
  let lastInteractionMs = Date.now();
  let lastTickMs = Date.now();
  let sessionStartedIso = new Date().toISOString();

  let localTimeState = {
    totalTimeSec: 0,
    sessionTimeSec: 0,
    sectionTimes: {},
    sectionStats: {},
    totalSolved: 0,
    totalCorrect: 0,
    bestStreak: 0,
    savedSetsCount: 0
  };

  let liveRows = [];
  let fetchedAtMs = 0;
  let lastSyncError = null;
  const liveListeners = new Set();

  function getClient() {
    if (sbClient) return sbClient;
    if (typeof window.supabase === 'undefined' || typeof window.supabase.createClient !== 'function') {
      return null;
    }
    try {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      return sbClient;
    } catch (e) {
      return null;
    }
  }

  function timeStoreKey(uid) {
    return `${TIME_STORE_PREFIX}_${uid || 'guest'}`;
  }

  function loadLocalTimeState(uid) {
    try {
      const raw = localStorage.getItem(timeStoreKey(uid));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          localTimeState = {
            totalTimeSec: Number(parsed.totalTimeSec) || 0,
            sessionTimeSec: Number(parsed.sessionTimeSec) || 0,
            sectionTimes: parsed.sectionTimes && typeof parsed.sectionTimes === 'object' ? parsed.sectionTimes : {},
            sectionStats: parsed.sectionStats && typeof parsed.sectionStats === 'object' ? parsed.sectionStats : {},
            totalSolved: Number(parsed.totalSolved) || 0,
            totalCorrect: Number(parsed.totalCorrect) || 0,
            bestStreak: Number(parsed.bestStreak) || 0,
            savedSetsCount: Number(parsed.savedSetsCount) || 0
          };
          return;
        }
      }
    } catch (e) {}
    localTimeState = {
      totalTimeSec: 0,
      sessionTimeSec: 0,
      sectionTimes: {},
      sectionStats: {},
      totalSolved: 0,
      totalCorrect: 0,
      bestStreak: 0,
      savedSetsCount: 0
    };
  }

  function saveLocalTimeState() {
    if (!activeUser) return;
    try {
      localStorage.setItem(timeStoreKey(activeUser.uid), JSON.stringify(localTimeState));
    } catch (e) {}
  }

  function formatDuration(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }

  function isRowOnline(row) {
    if (!row || row.is_online === false) return false;
    const seen = Date.parse(row.last_seen_at || '');
    if (!seen || Number.isNaN(seen)) return false;
    return (Date.now() - seen) <= ONLINE_WINDOW_MS;
  }

  function getEstimatedSessionSec(row) {
    if (!row) return 0;
    const base = Number(row.session_time_sec) || 0;
    if (activeUser && row.student_id === activeUser.uid) {
      return Math.max(base, Math.floor(localTimeState.sessionTimeSec));
    }
    if (!isRowOnline(row) || !fetchedAtMs) return base;
    const extra = Math.max(0, Math.floor((Date.now() - fetchedAtMs) / 1000));
    return base + Math.min(extra, 30);
  }

  function getOnlineStudents() {
    const online = liveRows.filter(isRowOnline);
    online.sort((a, b) => (getEstimatedSessionSec(b) - getEstimatedSessionSec(a)));
    return online;
  }

  function notifyLiveListeners() {
    const online = getOnlineStudents();
    liveListeners.forEach(fn => {
      try { fn(online, liveRows, lastSyncError); } catch (e) {}
    });
  }

  function tickActiveSecond() {
    const now = Date.now();
    const delta = (now - lastTickMs) / 1000;
    lastTickMs = now;

    if (!activeUser) return;
    const visible = document.visibilityState === 'visible';
    const active = (now - lastInteractionMs) < IDLE_PAUSE_MS;

    if (visible && active && delta > 0 && delta < 10) {
      localTimeState.totalTimeSec += delta;
      localTimeState.sessionTimeSec += delta;
      if (currentSection) {
        localTimeState.sectionTimes[currentSection] =
          (Number(localTimeState.sectionTimes[currentSection]) || 0) + delta;
      }
      saveLocalTimeState();
    }
  }

  async function pushHeartbeat(isOnlineFlag = true) {
    const client = getClient();
    if (!client || !activeUser) return;

    const nowIso = new Date().toISOString();
    const payload = {
      student_id: activeUser.uid,
      student_name: activeUser.displayName || 'Student',
      language: window.TrishaktiLang ? window.TrishaktiLang.get() : 'bilingual',
      current_view: currentView || 'chapters',
      current_activity: String(currentActivity || 'Dashboard').slice(0, 160),
      current_section: currentSection || null,
      is_online: Boolean(isOnlineFlag),
      session_started_at: sessionStartedIso,
      last_seen_at: nowIso,
      total_time_sec: Math.round(localTimeState.totalTimeSec),
      session_time_sec: Math.round(localTimeState.sessionTimeSec),
      total_solved: Math.round(localTimeState.totalSolved),
      total_correct: Math.round(localTimeState.totalCorrect),
      best_streak: Math.round(localTimeState.bestStreak),
      saved_sets_count: Math.round(localTimeState.savedSetsCount),
      section_times: Object.fromEntries(
        Object.entries(localTimeState.sectionTimes).map(([k, v]) => [k, Math.round(Number(v) || 0)])
      ),
      section_stats: localTimeState.sectionStats || {},
      updated_at: nowIso
    };

    try {
      const { error } = await client
        .from('student_activity')
        .upsert(payload, { onConflict: 'student_id' });
      lastSyncError = error ? error.message : null;
    } catch (e) {
      lastSyncError = e && e.message ? e.message : 'sync_failed';
    }
  }

  async function fetchLiveStudents() {
    const client = getClient();
    if (!client) return;
    try {
      const { data, error } = await client
        .from('student_activity')
        .select('*')
        .order('last_seen_at', { ascending: false })
        .limit(100);
      if (error) {
        lastSyncError = error.message;
        notifyLiveListeners();
        return;
      }
      lastSyncError = null;
      liveRows = Array.isArray(data) ? data : [];
      fetchedAtMs = Date.now();
      notifyLiveListeners();
    } catch (e) {
      lastSyncError = e && e.message ? e.message : 'fetch_failed';
      notifyLiveListeners();
    }
  }

  function startRealtime() {
    const client = getClient();
    if (!client || realtimeChannel) return;
    try {
      realtimeChannel = client
        .channel('trishakti-live-activity')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'student_activity' },
          () => {
            fetchLiveStudents();
          }
        )
        .subscribe();
    } catch (e) {
      // Polling fallback handles live updates
    }
  }

  function startTimers() {
    if (!secondTimer) {
      lastTickMs = Date.now();
      secondTimer = window.setInterval(() => {
        tickActiveSecond();
        notifyLiveListeners();
      }, 1000);
    }
    if (!heartbeatTimer) {
      heartbeatTimer = window.setInterval(() => {
        if (activeUser && document.visibilityState === 'visible') {
          pushHeartbeat(true);
        }
        fetchLiveStudents();
      }, HEARTBEAT_MS);
    }
  }

  function markInteraction() {
    lastInteractionMs = Date.now();
  }

  function init() {
    if (initialized) return;
    initialized = true;

    ['click', 'keydown', 'scroll', 'touchstart', 'mousemove'].forEach(ev => {
      window.addEventListener(ev, markInteraction, { passive: true });
    });

    document.addEventListener('visibilitychange', () => {
      tickActiveSecond();
      if (document.visibilityState === 'hidden') {
        if (activeUser) pushHeartbeat(false);
      } else {
        markInteraction();
        if (activeUser) pushHeartbeat(true);
        fetchLiveStudents();
      }
    });

    const handleLeave = () => {
      tickActiveSecond();
      if (activeUser) {
        saveLocalTimeState();
        pushHeartbeat(false);
      }
    };
    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);

    startRealtime();
    startTimers();
    fetchLiveStudents();
  }

  function onLogin(user) {
    init();
    if (!user) return;
    const isNewUser = !activeUser || activeUser.uid !== user.uid;
    activeUser = user;
    if (isNewUser) {
      loadLocalTimeState(user.uid);
      localTimeState.sessionTimeSec = 0;
      sessionStartedIso = new Date().toISOString();
      saveLocalTimeState();
    }
    markInteraction();
    pushHeartbeat(true);
    fetchLiveStudents();
  }

  async function onLogout() {
    tickActiveSecond();
    if (activeUser) {
      saveLocalTimeState();
      await pushHeartbeat(false);
    }
    activeUser = null;
    currentSection = null;
    currentView = 'chapters';
    currentActivity = 'Browsing Chapters';
    fetchLiveStudents();
  }

  function setActivity(viewKey, label, sectionKey = null) {
    tickActiveSecond();
    currentView = viewKey || 'chapters';
    currentActivity = label || 'Dashboard';
    currentSection = sectionKey || null;
    if (activeUser) {
      pushHeartbeat(true);
    }
  }

  function syncChapterStats(statsObj) {
    if (!statsObj) return;
    localTimeState.totalSolved = Number(statsObj.totalSolved) || 0;
    localTimeState.totalCorrect = Number(statsObj.totalCorrect) || 0;
    localTimeState.bestStreak = Number(statsObj.bestStreak) || 0;
    localTimeState.savedSetsCount = Number(statsObj.savedSetsCount) || 0;
    if (statsObj.sectionStats && typeof statsObj.sectionStats === 'object') {
      localTimeState.sectionStats = statsObj.sectionStats;
    }
    saveLocalTimeState();
    if (activeUser) {
      pushHeartbeat(true);
    }
  }

  async function recordCompletedSet(savedRecord) {
    const client = getClient();
    if (!client || !activeUser || !savedRecord) return;
    const payload = {
      id: String(savedRecord.id || ('SET_' + Date.now())),
      student_id: activeUser.uid,
      student_name: activeUser.displayName || 'Student',
      chapter_id: 'series',
      section_id: savedRecord.sectionId || null,
      section_title: String(savedRecord.sectionTitle || 'Practice Set').slice(0, 200),
      total_questions: Math.round(Number(savedRecord.total) || 0),
      correct_count: Math.round(Number(savedRecord.correct) || 0),
      accuracy: Math.max(0, Math.min(100, Math.round(Number(savedRecord.accuracy) || 0))),
      best_streak: Math.round(Number(savedRecord.bestStreak) || 0),
      total_time_sec: Math.round(Number(savedRecord.totalTimeSec) || 0),
      completed_at: new Date(savedRecord.completedAt || Date.now()).toISOString()
    };
    try {
      await client.from('practice_sets').upsert(payload, { onConflict: 'id' });
    } catch (e) {
      // Non-fatal if offline
    }
  }

  function subscribeLive(fn) {
    liveListeners.add(fn);
    fn(getOnlineStudents(), liveRows, lastSyncError);
    return () => liveListeners.delete(fn);
  }

  window.TrishaktiLive = {
    URL: SUPABASE_URL,
    KEY: SUPABASE_KEY,
    init,
    onLogin,
    onLogout,
    setActivity,
    syncChapterStats,
    recordCompletedSet,
    subscribeLive,
    getOnlineStudents,
    getAllRows: () => liveRows,
    getEstimatedSessionSec,
    getMySessionSec: () => Math.floor(localTimeState.sessionTimeSec),
    isRowOnline,
    formatDuration,
    refreshNow: fetchLiveStudents
  };
})();
