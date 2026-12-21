/* ==========================================================================
   TRISHAKTI REASONING — Scalable Chapters Registry (Global i18n Ready)
   --------------------------------------------------------------------------
   नया चैप्टर जोड़ने के लिए (How to add Chapter 3, 4, ... later):
   1. `chapters/<slug>/` फ़ोल्डर में नए चैप्टर की JS/data फ़ाइल बनाएँ।
   2. `index.html` में उस चैप्टर का `<script>` शामिल करें।
   3. नीचे `CHAPTERS` array में एक नया ऑब्जेक्ट जोड़ दें — Dashboard कार्ड
      और रूटिंग अपने आप बन जाएगी!
   ========================================================================== */

(function () {
  'use strict';

  const CHAPTERS = [
    {
      id: 'series',
      number: 1,
      titleEn: 'Series',
      titleHi: 'श्रृंखला (Series)',
      subtitleEn: 'Number Series Practice Hub',
      subtitleHi: 'संख्या श्रृंखला प्रैक्टिस हब',
      descriptionEn: 'Basic, Multiply (+/-), Step Form, Mix, Illogical, High Level & Wrong Number Series — with step-by-step solutions for every question.',
      descriptionHi: 'बेसिक, मल्टीप्लाई (+/-), स्टेप फॉर्म, मिक्स्ड, इललॉजिकल, हाई लेवल और गलत संख्या श्रृंखला — हर सवाल का चरण-दर-चरण हल।',
      status: 'active',
      icon: '🔢',
      accent: 'blue',
      totalQuestions: 70,
      classroomQuestions: 49,
      extraQuestions: 21,
      sectionsCount: 8,
      mountModule: 'SeriesChapter',
      storageKeyPrefix: 'ns_practice_hub_v2'
    },
    {
      id: 'alphabet-series',
      number: 2,
      titleEn: 'Alphabet Series',
      titleHi: 'वर्णमाला श्रृंखला',
      subtitleEn: '2D Horizontal Step-by-Step',
      subtitleHi: '2D चरण-दर-चरण हल (Q.1, Q.2, Q.4)',
      descriptionEn: 'Interactive 2D A–Z horizontal board with hop-arc animation, live teaching narration & Left→Left Minus demo (Q.1, Q.2, Q.4).',
      descriptionHi: 'इंटरैक्टिव 2D A–Z बोर्ड, हॉप-आर्क एनीमेशन, चरण-दर-चरण व्याख्या और बायाँ→बायाँ माइनस डेमो (Q.1, Q.2, Q.4)।',
      status: 'active',
      icon: '🔤',
      accent: 'emerald',
      totalQuestions: 3,
      classroomQuestions: 3,
      extraQuestions: 0,
      sectionsCount: 1,
      mountModule: 'AlphabetSeriesChapter',
      storageKeyPrefix: 'alpha_series_v1'
    }
  ];

  window.TrishaktiChapters = {
    list: CHAPTERS,
    getById(id) {
      return CHAPTERS.find(c => c.id === id) || null;
    },
    getActiveCount() {
      return CHAPTERS.filter(c => c.status === 'active').length;
    }
  };
})();
