# Trishakti Reasoning (त्रिशक्ति रीजनिंग)

Full-fledged chapter-wise Reasoning Practice Portal — zero backend, zero Firebase, completely offline-ready (works directly by opening `index.html` or serving locally/hosting statically).

## Flow
1. **Big Intro Animation** — Full-screen **Trishakti Reasoning** animated intro with the golden **Trishakti Defence** crest (`assets/trishakti-logo.png`), `Logic • Speed • Accuracy`, `Skip Intro →`, and `↻ Intro` replay button.
2. **Simple Student Login Page** — Students only enter their **Name** and choose their preferred website language (**English** | **हिंदी** | **Bilingual**). Selecting a language switches the **entire portal** immediately (Login, Dashboard, Chapters, and Chapter 1) and persists in browser cache (`localStorage`).
3. **Reasoning Hub (Dashboard)** — Shows the **REASONING** heading, student greeting, overall stats, and scalable **Chapters** grid:
   - **Chapter 01: Series (Number Series)** — Live! Complete **70-question** practice hub (`49 Classroom PDF Q1–Q49 + 21 Extra Questions`), **8 sections**, filters, MCQ / Type Answer mode, **English / हिंदी / Bilingual** language switcher, streak praise, detailed step-by-step solutions, saved sets, review mode, and auto-save resume progress.
   - **Chapter 02: Alphabet Series** — Listed as a *Coming Soon* placeholder card.

## Language Switcher in Chapter 01
Students can switch between **English**, **हिंदी (Hindi)**, and **Bilingual (English + हिंदी)** from:
- Chapter 01 Home controls bar
- Inside the Practice Arena (mid-quiz!)
- Saved Sets & Review Solutions pages

The selected language is automatically saved in `localStorage` for each student.

## How to Run
- **Direct Open:** Double-click [index.html](index.html) in any browser — no server or build step needed.
- **Local Server (optional):**
  ```bash
  npx serve .
  # or
  python -m http.server 8080
  ```

## Folder Structure
```text
├── index.html                  # App shell: Intro -> Login -> Reasoning Hub -> Chapter Host
├── assets/
│   ├── trishakti-logo.png      # Transparent HD Trishakti Defence logo
│   └── favicon.png             # Browser tab icon
├── css/styles.css              # Design tokens, intro animation, dashboard & chapter styles
├── js/
│   ├── chapters-data.js        # Chapters registry (Ch 1: Series active, Ch 2: Alphabet Series locked)
│   ├── auth.js                 # Local browser student accounts & session manager
│   ├── storage.js              # Per-user localStorage progress helper
│   ├── intro.js                # Intro animation controller (particles, progress, skip, replay)
│   └── app.js                  # Main router & dashboard renderer
└── chapters/
    └── series/
        ├── questions.js        # All 70 questions & 8 sections (English + Hindi + Bilingual)
        └── series-app.js       # Full Number Series Practice Hub module
```

## How to Add Future Chapters (Chapter 02, 03, ...)
1. Create a folder like `chapters/alphabet-series/` with `questions.js` and `alphabet-app.js` exposing `window.AlphabetSeriesChapter = { mount(container, opts), unmount() }`.
2. Add the `<script>` tags inside [index.html](index.html) below the Series chapter scripts.
3. Update the entry in [js/chapters-data.js](js/chapters-data.js) from `status: 'coming_soon'` to `status: 'active'` with `mountModule`, `storageKeyPrefix`, and question counts.
