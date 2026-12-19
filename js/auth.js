/* ==========================================================================
   TRISHAKTI REASONING — Simple Name + Language Student Session Service
   Stores active student profile locally in browser localStorage.
   No email/password friction — students enter their Name & pick Language.
   ========================================================================== */

(function () {
  'use strict';

  const SESSION_KEY = 'trishakti_active_user_v1';
  let currentUser = null;
  const subscribers = new Set();

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(user) {
    try {
      if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      // Ignore storage restrictions
    }
  }

  function makeUid(name) {
    const clean = String(name || '').trim();
    const slug = clean
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 24);
    let hash = 2166136261;
    for (let i = 0; i < clean.length; i++) {
      hash ^= clean.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'stu_' + (slug || ('name_' + (hash >>> 0).toString(36)));
  }

  function notifySubscribers() {
    subscribers.forEach(fn => {
      try { fn(currentUser); } catch (e) {}
    });
  }

  function startAuthListener(onReady) {
    currentUser = loadSession();
    // Sync language from saved student profile if present
    if (currentUser && currentUser.preferredLang && window.TrishaktiLang) {
      const storedGlobal = window.TrishaktiLang.get();
      if (!storedGlobal) {
        window.TrishaktiLang.set(currentUser.preferredLang);
      }
    }
    notifySubscribers();
    if (typeof onReady === 'function') onReady(currentUser);
  }

  function subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  function loginWithName(nameInput, preferredLang) {
    const cleanName = String(nameInput || '').trim();
    if (!cleanName) {
      const msg = window.TrishaktiLang
        ? window.TrishaktiLang.tr('Please enter your name to continue.', 'कृपया आगे बढ़ने के लिए अपना नाम लिखें।')
        : 'Please enter your name.';
      throw new Error(msg);
    }
    const lang = preferredLang && ['en', 'hi', 'bilingual'].includes(preferredLang)
      ? preferredLang
      : (window.TrishaktiLang ? window.TrishaktiLang.get() : 'bilingual');

    if (window.TrishaktiLang) {
      window.TrishaktiLang.set(lang);
    }

    currentUser = {
      uid: makeUid(cleanName),
      displayName: cleanName,
      preferredLang: lang,
      loggedInAt: Date.now()
    };
    saveSession(currentUser);
    notifySubscribers();
    return currentUser;
  }

  function updateUserLanguage(lang) {
    if (!currentUser || !['en', 'hi', 'bilingual'].includes(lang)) return;
    currentUser.preferredLang = lang;
    saveSession(currentUser);
  }

  function logout() {
    saveSession(null);
    currentUser = null;
    notifySubscribers();
  }

  window.TrishaktiAuth = {
    startAuthListener,
    subscribe,
    getUser: () => currentUser,
    loginWithName,
    updateUserLanguage,
    logout
  };
})();
