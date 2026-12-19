/* ==========================================================================
   TRISHAKTI REASONING — Local Student Auth Service (No Firebase / Offline-Ready)
   Stores student accounts and current session locally in browser localStorage.
   Supports:
   - Create Account (Full Name, Email/Username, Password)
   - Sign In (Email/Username, Password)
   - Quick Entry (Enter Name only)
   - Sign Out & Session persistence across refresh
   ========================================================================== */

(function () {
  'use strict';

  const ACCOUNTS_KEY = 'trishakti_local_accounts_v1';
  const SESSION_KEY = 'trishakti_active_user_v1';

  let currentUser = null;
  const subscribers = new Set();

  function loadAccounts() {
    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveAccounts(accounts) {
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch (e) {
      // Ignore storage quota / sandbox restrictions
    }
  }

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

  function normalizeIdentifier(val) {
    return String(val || '').trim().toLowerCase();
  }

  function makeUid(identifier) {
    const clean = normalizeIdentifier(identifier).replace(/[^a-z0-9]/g, '_');
    return 'stu_' + (clean || Date.now().toString(36));
  }

  async function hashPassword(password) {
    const text = 'trishakti_v1:' + String(password || '');
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
      try {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) {
        // Fall through to lightweight fallback for non-secure file:// contexts
      }
    }
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fnv_' + (h >>> 0).toString(16);
  }

  function notifySubscribers() {
    subscribers.forEach(fn => {
      try {
        fn(currentUser);
      } catch (e) {
        // Keep remaining subscribers running
      }
    });
  }

  function startAuthListener(onReady) {
    currentUser = loadSession();
    notifySubscribers();
    if (typeof onReady === 'function') {
      onReady(currentUser);
    }
  }

  function subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  async function signUp(fullName, identifier, password) {
    const cleanName = String(fullName || '').trim();
    const idNorm = normalizeIdentifier(identifier);
    if (!cleanName) throw new Error('कृपया अपना पूरा नाम लिखें। / Please enter your full name.');
    if (!idNorm) throw new Error('कृपया ईमेल या यूज़रनेम लिखें। / Please enter an email or username.');
    if (!password || password.length < 4) throw new Error('पासवर्ड कम से कम 4 अक्षरों का होना चाहिए। / Password must be at least 4 characters.');

    const accounts = loadAccounts();
    if (accounts.some(a => a.idNorm === idNorm)) {
      throw new Error('यह ईमेल/यूज़रनेम पहले से बना हुआ है। कृपया Sign In करें। / Account already exists. Please Sign In.');
    }

    const passwordHash = await hashPassword(password);
    const uid = makeUid(idNorm);
    const newAccount = {
      uid,
      idNorm,
      displayName: cleanName,
      email: String(identifier).trim(),
      passwordHash,
      createdAt: Date.now()
    };
    accounts.push(newAccount);
    saveAccounts(accounts);

    currentUser = {
      uid,
      displayName: cleanName,
      email: newAccount.email,
      isGuest: false
    };
    saveSession(currentUser);
    notifySubscribers();
    return currentUser;
  }

  async function signIn(identifier, password) {
    const idNorm = normalizeIdentifier(identifier);
    if (!idNorm) throw new Error('कृपया ईमेल या यूज़रनेम लिखें। / Please enter your email or username.');
    if (!password) throw new Error('कृपया पासवर्ड लिखें। / Please enter your password.');

    const accounts = loadAccounts();
    const found = accounts.find(a => a.idNorm === idNorm);
    if (!found) {
      throw new Error('इस ईमेल/यूज़रनेम से कोई अकाउंट नहीं मिला। पहले Create Account करें। / Account not found.');
    }

    const passwordHash = await hashPassword(password);
    if (found.passwordHash !== passwordHash) {
      throw new Error('गलत पासवर्ड! कृपया दोबारा जांचें। / Incorrect password.');
    }

    currentUser = {
      uid: found.uid,
      displayName: found.displayName,
      email: found.email,
      isGuest: false
    };
    saveSession(currentUser);
    notifySubscribers();
    return currentUser;
  }

  function quickLogin(nameInput) {
    const cleanName = String(nameInput || '').trim() || 'Student';
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
    let hash = 2166136261;
    for (let i = 0; i < cleanName.length; i++) {
      hash ^= cleanName.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idSuffix = slug || ('name_' + (hash >>> 0).toString(36));
    currentUser = {
      uid: 'quick_' + idSuffix,
      displayName: cleanName,
      email: '',
      isGuest: true
    };
    saveSession(currentUser);
    notifySubscribers();
    return currentUser;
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
    signUp,
    signIn,
    quickLogin,
    logout
  };
})();
