/* =========================================================
   AURA STUDIO — PAPERS & TUTES FOR TEACHERS
   The price cards on the Tute packs page come from this file.

   name     Card title
   group    The title above the subject boxes. Subjects with the same group show together
   about    One line under the title
   points   Short facts, one per line
   prices   One row per item. "was" is the old price (optional)
   bundle   The highlighted offer (optional). Delete it if there isn't one
   order    The name used in the "Order on WhatsApp" message
   poster   Portfolio id of the poster (optional)
   video    Portfolio id of the video (optional)
   Prices are plain numbers: 10500 shows as "Rs. 10,500".
   ========================================================= */

window.STUDY_PACKS = [
  {
    name: "Combined Maths",
    group: "Science Stream",
    about: "A/L Combined Maths. 25 model papers and 30 lesson-wise tutes.",
    points: ["Final answers with every paper and tute", "1,664 questions in the tutes, 784 short and 880 long", "Pure and Applied, with drawings for frameworks, pulleys and rods", "Based on the NIE syllabus", "Unicode Word files with real Word equations, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 30 tutes", was: 19500, now: 18000 }
    ],
    order: "Combined Maths papers and tutes",
    poster: "papers-combined-maths"
  },
  {
    name: "Biology",
    group: "Science Stream",
    about: "A/L Science. 25 model papers and 21 lesson-wise tutes.",
    points: ["Answers for every Paper I and Paper II question", "1,734 MCQ, 84 structured and 160 essays in the tutes", "Labelled diagrams, graphs and pedigrees", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 21 tutes", was: 13650, now: 12600 }
    ],
    order: "Biology papers and tutes",
    poster: "papers-biology"
  },
  {
    name: "Physics",
    group: "Science Stream",
    about: "Past paper questions from 1980 to 2026, sorted lesson by lesson.",
    points: ["Unicode Word files, ready to print for theory and revision classes", "Can be supplied with your name and title on them"],
    prices: [
      { item: "One book", now: 1000 }
    ],
    bundle: { name: "Complete Physics Collection", note: "All 11 books", was: 11000, now: 8250 },
    order: "Physics past paper books",
    poster: "papers-physics",
    video: "reel-physics-papers"
  },
  {
    name: "Chemistry",
    group: "Science Stream",
    about: "Past papers from 2000 to 2026, and classified tutes.",
    points: ["Each year is a separate Word file", "Unicode, fully editable"],
    prices: [
      { item: "Classified tutes", was: 14000, now: 10500 },
      { item: "Past papers 2000–2026", was: 13000, now: 9750 }
    ],
    bundle: { name: "Complete Chemistry Bundle", note: "Classified tutes and past papers", was: 27000, now: 17550 },
    order: "Chemistry papers and tutes",
    poster: "papers-chemistry",
    video: "reel-chemistry-papers"
  },
  {
    name: "Science for Technology",
    group: "Technology Stream",
    about: "25 model papers and 25 lesson-wise tutes.",
    points: ["Answer key with every paper", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 25 tutes", was: 16250, now: 15000 }
    ],
    order: "Science for Technology papers and tutes",
    poster: "papers-sft"
  },
  {
    name: "Engineering Technology",
    group: "Technology Stream",
    about: "25 model papers and 17 lesson-wise tutes.",
    points: ["Answer key with every paper and tute", "Civil, electrical and electronic, and mechanical", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 17 tutes", was: 11050, now: 10200 }
    ],
    order: "Engineering Technology papers and tutes",
    poster: "papers-et"
  },
  {
    name: "ICT",
    group: "Technology Stream",
    about: "Information and Communication Technology. 25 model papers and 13 lesson-wise tutes.",
    points: ["MCQ answer key with every paper and tute", "1,607 MCQ, 100 SEQ and 159 essays in the tutes", "Python, networking, databases, web and IoT", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 13 tutes", was: 8450, now: 7800 }
    ],
    order: "ICT papers and tutes",
    poster: "papers-ict"
  },
  {
    name: "Accounting",
    group: "Commerce Stream",
    about: "A/L Commerce. 25 model papers and 16 lesson-wise tutes.",
    points: ["Answers with worked Paper II solutions", "1,253 MCQ, 352 short and 109 essays in the tutes", "Financial accounts, company accounts and costing", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 16 tutes", was: 10400, now: 9600 }
    ],
    order: "Accounting papers and tutes",
    poster: "papers-accounting"
  },
  {
    name: "Business Studies",
    group: "Commerce Stream",
    about: "A/L Commerce. 25 model papers and 18 lesson-wise tutes.",
    points: ["Answer key with every paper and tute", "2025 A/L exam paper format", "Paper II with case studies and calculations", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 18 tutes", was: 11700, now: 10800 }
    ],
    order: "Business Studies papers and tutes",
    poster: "papers-business-studies"
  },
  {
    name: "Economics",
    group: "Commerce Stream",
    about: "A/L Commerce. 25 model papers and 12 lesson-wise tutes.",
    points: ["Answer key with every paper and tute", "1,511 MCQ, 105 SEQ and 100 essays in the tutes", "Graphs, data tables and calculations", "Checked against the NIE syllabus", "Unicode Word files, fully editable"],
    prices: [
      { item: "One model paper", now: 650 },
      { item: "All 25 papers", was: 16250, now: 15000 },
      { item: "One lesson tute", now: 650 },
      { item: "All 12 tutes", was: 7800, now: 7200 }
    ],
    order: "Economics papers and tutes",
    poster: "papers-economics"
  },
  {
    name: "O/L Science",
    group: "Ordinary Level",
    about: "Grade 11 model papers 01–15 and two target books.",
    points: ["Sinhala and English medium", "1,178 questions in the target books", "Unicode Word files, or FM Abhaya for Sinhala"],
    prices: [
      { item: "One model paper", now: 500 },
      { item: "Target MCQ 700", note: "700 MCQ, 20 SEQ, 25 essay", now: 1500 },
      { item: "Target Paper Book", note: "300 MCQ, 60 SEQ, 73 essay", now: 1500 }
    ],
    bundle: { name: "Complete Science Pack", note: "All 15 papers and both books", was: 10500, now: 7500 },
    order: "Science papers and books",
    poster: "papers-science",
    video: "reel-science-papers"
  }
];

/* Videos shown in the "Reels we've made" row on the Social media page (portfolio ids, up to 4) */
window.HOME_REELS = ["reel-chemistry-2029-opening", "reel-aura-services", "reel-chemistry-2029-seminar", "reel-papers-prices"];
