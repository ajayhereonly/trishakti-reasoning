/* ==========================================================================
   TRISHAKTI REASONING — Scalable Chapters Registry
   --------------------------------------------------------------------------
   नया चैप्टर जोड़ने के लिए (How to add Chapter 3, 4, ... later):
   1. `chapters/<slug>/` फ़ोल्डर में नए चैप्टर के JS/data फ़ाइल बनाएँ।
   2. `index.html` में उस चैप्टर का `<script>` शामिल करें।
   3. नीचे `CHAPTERS` array में एक नया ऑब्जेक्ट जोड़ दें — Dashboard कार्ड
      और रूटिंग अपने आप बन जाएगी!

   Example template for future chapters:
   {
     id: 'coding-decoding',
     number: 3,
     title: 'Coding-Decoding',
     hiTitle: 'कूटलेखन - कूटवाचन',
     description: 'Letter shifting, number coding, mixed coding & more.',
     status: 'active', // 'active' या 'coming_soon'
     icon: '🔐',
     accent: 'emerald',
     totalQuestions: 50,
     classroomQuestions: 35,
     extraQuestions: 15,
     sectionsCount: 5,
     mountModule: 'CodingDecodingChapter'
   }
   ========================================================================== */

(function () {
  'use strict';

  const CHAPTERS = [
    {
      id: 'series',
      number: 1,
      title: 'Series',
      subtitle: 'Number Series Practice Hub',
      hiTitle: 'संख्या श्रृंखला (Series)',
      description: 'Basic, Multiply (+/-), Step Form, Mix, Illogical, High Level & Wrong Number Series — हर सवाल का विस्तृत हिंदी-इंग्लिश हल।',
      status: 'active',
      icon: '🔢',
      accent: 'blue',
      tags: ['Must Know Basics', 'MCQ + Type Mode', 'Auto-Save'],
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
      title: 'Alphabet Series',
      subtitle: 'Coming Soon',
      hiTitle: 'वर्णमाला श्रृंखला (Alphabet Series)',
      description: 'यह अगला अध्याय है — जल्द ही इसमें सभी क्लासरूम और एक्स्ट्रा प्रश्न जोड़े जाएंगे।',
      status: 'coming_soon',
      icon: '🔤',
      accent: 'slate',
      tags: ['Chapter 02', 'Upcoming'],
      totalQuestions: null,
      classroomQuestions: null,
      extraQuestions: null,
      sectionsCount: null,
      mountModule: null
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
