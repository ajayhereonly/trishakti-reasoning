/* ==========================================================================
   TRISHAKTI REASONING — Global Website Language Manager
   Single source of truth for language across Login, Dashboard & ALL Chapters.
   Supported modes: 'en' (English) | 'hi' (हिंदी) | 'bilingual' (English + हिंदी)
   Persisted in localStorage ('trishakti_lang_v1').
   ========================================================================== */

(function () {
  'use strict';

  const LANG_KEY = 'trishakti_lang_v1';
  const VALID = ['en', 'hi', 'bilingual'];
  const listeners = new Set();

  function readStored() {
    try {
      const val = localStorage.getItem(LANG_KEY);
      return VALID.includes(val) ? val : 'bilingual';
    } catch (e) {
      return 'bilingual';
    }
  }

  let currentLang = readStored();

  function get() {
    return currentLang;
  }

  function set(nextLang) {
    if (!VALID.includes(nextLang)) return currentLang;
    currentLang = nextLang;
    try {
      localStorage.setItem(LANG_KEY, currentLang);
    } catch (e) {
      // Ignore storage restrictions
    }
    try {
      document.documentElement.setAttribute('lang', currentLang === 'en' ? 'en' : 'hi');
    } catch (e) {}
    listeners.forEach(fn => {
      try { fn(currentLang); } catch (e) {}
    });
    return currentLang;
  }

  function tr(en, hi, sep = ' / ') {
    if (currentLang === 'en') return en;
    if (currentLang === 'hi') return hi;
    return en === hi ? en : `${en}${sep}${hi}`;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Apply document lang attribute right away
  try {
    document.documentElement.setAttribute('lang', currentLang === 'en' ? 'en' : 'hi');
  } catch (e) {}

  window.TrishaktiLang = {
    get,
    set,
    tr,
    subscribe,
    VALID
  };
})();
