/* =========================================================
   AURA STUDIO — PORTFOLIO DATA
   This is the only file you edit to add, remove or reorder work.
   The website builds the portfolio from this list automatically.

   TO ADD A NEW DESIGN
   1. Export it from Canva/Photoshop as JPG or WebP (about 2000 px on the long side).
   2. Put it in  images/portfolio/full/  (for example  my-new-poster.jpg).
   3. Optional: a smaller copy (about 800 px) in  images/portfolio/thumb/  loads faster.
   4. Copy one block below, paste it where you want it to appear, and edit it.

   FIELDS
   id           Short unique name, lowercase with dashes. Also used in share links.
   title        Shown under the design.
   categories   One or more filter ids from PORTFOLIO_FILTERS (see bottom of this file).
   size         Format shown under the title, e.g. "A4 flyer" or "Banner, 5 × 3 ft".
   image        The full-size image (required).
   thumb        Smaller image for the grid (optional; uses image if left out).
   gallery      Extra images for the same project, e.g. other sizes (optional).
   video        A video file from the videos folder, e.g. "videos/my-reel.mp4" (optional).
                The image is then used as the video's cover picture.
   order        For papers and tutes you sell: the name used in the "Order on WhatsApp" message (optional).
   description  One or two sentences shown when the design is opened.
   year         e.g. "2026" (optional; hidden when empty).
   featured     true = also shown on the homepage (keep this to about 8).
   visible      false = hidden everywhere without deleting it.
   ========================================================= */

window.PORTFOLIO = [
  {
    id: "lumora-hotel-menu",
    title: "Lumora Fresh Wave hotel menu",
    categories: ["hospitality", "business"],
    size: "A4 menu, multi-page",
    image: "images/portfolio/full/lumora-hotel-menu.webp",
    thumb: "images/portfolio/thumb/lumora-hotel-menu.webp",
    gallery: ["images/portfolio/full/lumora-hotel-menu-2.webp", "images/portfolio/full/lumora-hotel-menu-3.webp", "images/portfolio/full/lumora-hotel-menu-4.webp", "images/portfolio/full/lumora-hotel-menu-5.webp"],
    description: "Multi-page menu for a hotel in Hiriketiya, with food photography, clear sections and easy-to-read prices.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "al-chemistry-2028-launch",
    title: "A/L Chemistry 2028 class launch",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-chemistry-2028-launch.webp",
    thumb: "images/portfolio/thumb/al-chemistry-2028-launch.webp",
    description: "Bilingual launch post for Sinhala- and English-medium A/L Chemistry classes, with a separate theory schedule for each medium.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "reel-chemistry-2029-opening",
    title: "A/L Chemistry 2029 opening seminar reel",
    categories: ["video", "education"],
    size: "Video, 0:31",
    video: "videos/reel-chemistry-2029-opening.mp4",
    image: "images/portfolio/full/reel-chemistry-2029-opening.webp",
    thumb: "images/portfolio/thumb/reel-chemistry-2029-opening.webp",
    description: "Reel for a teacher's opening seminar, with a flip calendar, portrait, venue and contact number.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-electromagnetic-induction",
    title: "Electromagnetic Induction tute cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-electromagnetic-induction.webp",
    thumb: "images/portfolio/thumb/cover-electromagnetic-induction.webp",
    description: "Black-and-white cover for an A/L Physics tute, with a drawn magnet, coil and galvanometer and the key equations.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "inkstich-business-card",
    title: "InkStich business card",
    categories: ["cards", "business"],
    size: "Business card, front and back",
    image: "images/portfolio/full/inkstich-business-card.webp",
    thumb: "images/portfolio/thumb/inkstich-business-card.webp",
    gallery: ["images/portfolio/full/inkstich-business-card-2.webp"],
    description: "Two-sided card for a custom apparel brand in Canada, with a stitched-fabric edge and icons for each product.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "restaurant-delivery-poster",
    title: "Restaurant delivery poster",
    categories: ["banners", "hospitality", "business"],
    size: "Poster, 2 × 3 ft",
    image: "images/portfolio/full/restaurant-delivery-poster.webp",
    thumb: "images/portfolio/thumb/restaurant-delivery-poster.webp",
    description: "Sinhala delivery promotion for a restaurant, with food photography, a WhatsApp order number and delivery hours.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "lumora-guest-card",
    title: "Lumora guest information card",
    categories: ["hospitality", "business"],
    size: "A4 guest card",
    image: "images/portfolio/full/lumora-guest-card.webp",
    thumb: "images/portfolio/thumb/lumora-guest-card.webp",
    description: "Room information card for hotel guests, covering check-in, breakfast, Wi-Fi, services, guidelines and contacts on one page.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "reel-aura-services",
    title: "Aura Studio services video",
    categories: ["video", "business"],
    size: "Video, 0:51",
    video: "videos/reel-aura-services.mp4",
    image: "images/portfolio/full/reel-aura-services.webp",
    thumb: "images/portfolio/thumb/reel-aura-services.webp",
    description: "Our own services video, covering typesetting, print, social media and video design.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "land-sale-post",
    title: "Land sale announcement",
    categories: ["social", "business"],
    size: "Social media post",
    image: "images/portfolio/full/land-sale-post.webp",
    thumb: "images/portfolio/thumb/land-sale-post.webp",
    description: "Sinhala property sale post for two land plots near a main road, listing plot sizes, approvals and a contact number.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "al-2029-back-cover",
    title: "A/L 2029 Physics and Chemistry back cover",
    categories: ["covers", "education"],
    size: "A4 back cover",
    image: "images/portfolio/full/al-2029-back-cover.webp",
    thumb: "images/portfolio/thumb/al-2029-back-cover.webp",
    description: "Bilingual tute back cover promoting two teachers, with portraits, qualifications, contact numbers and the class start date.",
    year: "",
    featured: true,
    visible: true
  },
  {
    id: "cover-gravitational-fields",
    title: "Gravitational Fields seminar cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-gravitational-fields.webp",
    thumb: "images/portfolio/thumb/cover-gravitational-fields.webp",
    description: "Special seminar cover for A/L Physics, built around a planet, its field lines and an orbiting mass.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "papers-science",
    title: "O/L Science papers poster",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/papers-science.webp",
    thumb: "images/portfolio/thumb/papers-science.webp",
    order: "Science papers and books",
    description: "Grade 11 Science model papers and target books, with prices.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "asha-hair-studio-card",
    title: "Asha Hair Care Studio business card",
    categories: ["cards", "business"],
    size: "Business card, front and back",
    image: "images/portfolio/full/asha-hair-studio-card.webp",
    thumb: "images/portfolio/thumb/asha-hair-studio-card.webp",
    gallery: ["images/portfolio/full/asha-hair-studio-card-2.webp"],
    description: "Two-sided salon card in brown and cream, with a script name, the service list and an Instagram QR code.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-magnetic-field",
    title: "Magnetic Field tute cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-magnetic-field.webp",
    thumb: "images/portfolio/thumb/cover-magnetic-field.webp",
    description: "A/L Physics tute cover showing the magnetic field around a straight current-carrying wire.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "lumora-wifi-sign",
    title: "Lumora Wi-Fi sign",
    categories: ["hospitality", "business"],
    size: "A4 sign",
    image: "images/portfolio/full/lumora-wifi-sign.webp",
    thumb: "images/portfolio/thumb/lumora-wifi-sign.webp",
    description: "Scan-to-connect Wi-Fi sign for hotel guests. The password is hidden in this sample.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "reel-chemistry-2029-seminar",
    title: "A/L Chemistry 2029 seminar reel",
    categories: ["video", "education"],
    size: "Video, 0:32",
    video: "videos/reel-chemistry-2029-seminar.mp4",
    image: "images/portfolio/full/reel-chemistry-2029-seminar.webp",
    thumb: "images/portfolio/thumb/reel-chemistry-2029-seminar.webp",
    description: "A second reel for the same seminar in a lighter style, with an animated date, map pin and bilingual text.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-2029-syllabus-cover",
    title: "A/L Physics 2029 syllabus cover",
    categories: ["covers", "education"],
    size: "A4 cover, front and back",
    image: "images/portfolio/full/al-physics-2029-syllabus-cover.webp",
    thumb: "images/portfolio/thumb/al-physics-2029-syllabus-cover.webp",
    gallery: ["images/portfolio/full/al-physics-2029-syllabus-cover-2.webp"],
    description: "Front and back covers for a syllabus and mathematics tute, with the teacher's profile and class features in Sinhala on the back.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "inkstich-visiting-card",
    title: "InkStich visiting card",
    categories: ["cards", "business"],
    size: "Business card, front and back",
    image: "images/portfolio/full/inkstich-visiting-card.webp",
    thumb: "images/portfolio/thumb/inkstich-visiting-card.webp",
    gallery: ["images/portfolio/full/inkstich-visiting-card-2.webp"],
    description: "A lighter card design for the same apparel brand, with a flowing ribbon in the brand colours across both sides.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "papers-chemistry",
    title: "Chemistry papers and tutes poster",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/papers-chemistry.webp",
    thumb: "images/portfolio/thumb/papers-chemistry.webp",
    order: "Chemistry papers and tutes",
    description: "Chemistry past papers from 2000 to 2026 and classified tutes, with bundle prices.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-circular-motion",
    title: "Circular Motion tute cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-circular-motion.webp",
    thumb: "images/portfolio/thumb/cover-circular-motion.webp",
    description: "A/L Physics tute cover with a conical pendulum and a circular motion diagram.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "lumora-review-sign",
    title: "Lumora guest review sign",
    categories: ["hospitality", "business"],
    size: "A4 sign",
    image: "images/portfolio/full/lumora-review-sign.webp",
    thumb: "images/portfolio/thumb/lumora-review-sign.webp",
    description: "Rate-us sign with a decorative border and QR codes for Booking.com and Google reviews.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-thermodynamics",
    title: "Thermodynamics tute cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-thermodynamics.webp",
    thumb: "images/portfolio/thumb/cover-thermodynamics.webp",
    description: "A/L Physics tute cover with a gas piston, a P-V cycle graph and a thermometer.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "reel-papers-prices",
    title: "Papers and tutes price video",
    categories: ["video", "education"],
    size: "Video, 0:30",
    video: "videos/reel-papers-prices.mp4",
    image: "images/portfolio/full/reel-papers-prices.webp",
    thumb: "images/portfolio/thumb/reel-papers-prices.webp",
    order: "papers and tutes",
    description: "Science, Chemistry and Physics papers and tutes, with prices, in 30 seconds.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-hydrostatics",
    title: "Hydrostatics tute cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-hydrostatics.webp",
    thumb: "images/portfolio/thumb/cover-hydrostatics.webp",
    description: "A/L Physics tute cover with a floating block, a pressure graph and a U-tube.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-rotational-motion",
    title: "Rotational Motion tute cover",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-rotational-motion.webp",
    thumb: "images/portfolio/thumb/cover-rotational-motion.webp",
    description: "A/L Physics tute cover with a flywheel, an angular velocity graph and a rolling wheel.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "cover-linear-momentum-sinhala",
    title: "Linear Momentum tute cover (Sinhala)",
    categories: ["covers", "education"],
    size: "A4 cover page",
    image: "images/portfolio/full/cover-linear-momentum-sinhala.webp",
    thumb: "images/portfolio/thumb/cover-linear-momentum-sinhala.webp",
    description: "Sinhala-titled A/L Physics tute cover with a Newton's cradle and a momentum graph.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "papers-physics",
    title: "Physics past papers poster",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/papers-physics.webp",
    thumb: "images/portfolio/thumb/papers-physics.webp",
    order: "Physics past paper books",
    description: "Physics past paper questions from 1980 to 2026, sorted lesson by lesson into 11 books.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "new-year-2026-accounting",
    title: "New Year 2026 greeting",
    categories: ["social", "business"],
    size: "Social media post",
    image: "images/portfolio/full/new-year-2026-accounting.webp",
    thumb: "images/portfolio/thumb/new-year-2026-accounting.webp",
    description: "Gold-on-black New Year post for an accounting teacher, built around a cut-out portrait and 3D year numerals.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-class-schedule",
    title: "A/L Physics class schedule",
    categories: ["flyers", "education"],
    size: "A4 flyer",
    image: "images/portfolio/full/al-physics-class-schedule.webp",
    thumb: "images/portfolio/thumb/al-physics-class-schedule.webp",
    description: "Black-and-white A4 schedule covering theory, revision and paper classes, with the lesson topics for each session.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-economics-online-revision",
    title: "A/L Economics online revision",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-economics-online-revision.webp",
    thumb: "images/portfolio/thumb/al-economics-online-revision.webp",
    description: "Online revision campaign listing theory, lesson papers, revision, short notes and Zoom details, with a Sinhala schedule.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "reel-past-papers",
    title: "Past paper collection video",
    categories: ["video", "education"],
    size: "Video, 0:46",
    video: "videos/reel-past-papers.mp4",
    image: "images/portfolio/full/reel-past-papers.webp",
    thumb: "images/portfolio/thumb/reel-past-papers.webp",
    order: "past paper collections",
    description: "A closer look at the Chemistry and Physics past paper collections and what's included.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "ol-commerce-banner",
    title: "O/L Commerce class banner",
    categories: ["banners", "education"],
    size: "Banner, 5 × 3 ft",
    image: "images/portfolio/full/ol-commerce-banner.webp",
    thumb: "images/portfolio/thumb/ol-commerce-banner.webp",
    description: "Wide banner for Grade 10 and 11 Commerce classes offered in Sinhala and English medium.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-revision-2027",
    title: "A/L Physics 2027 revision",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-physics-revision-2027.webp",
    thumb: "images/portfolio/thumb/al-physics-revision-2027.webp",
    description: "English-medium revision announcement starting with electric fields and vectors, with the date, time and venue.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "music-concert-poster",
    title: "Concert poster",
    categories: ["social", "business"],
    size: "Social media post",
    image: "images/portfolio/full/music-concert-poster.webp",
    thumb: "images/portfolio/thumb/music-concert-poster.webp",
    description: "Event poster for a music concert in Colombo, with the lineup, date, venue and ticket details.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "papers-sft",
    title: "Science for Technology poster",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/papers-sft.webp",
    thumb: "images/portfolio/thumb/papers-sft.webp",
    order: "Science for Technology papers and tutes",
    description: "25 SFT model papers and 25 lesson-wise tutes, with prices.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "restaurant-food-menu",
    title: "Restaurant food menu",
    categories: ["banners", "hospitality", "business"],
    size: "Menu board, 707 × 500 mm",
    image: "images/portfolio/full/restaurant-food-menu.webp",
    thumb: "images/portfolio/thumb/restaurant-food-menu.webp",
    gallery: ["images/portfolio/full/restaurant-food-menu-2.webp"],
    description: "The full menu in landscape and portrait layouts, with prices by portion size across every section.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-electric-fields",
    title: "Electric fields online revision",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-physics-electric-fields.webp",
    thumb: "images/portfolio/thumb/al-physics-electric-fields.webp",
    description: "Sinhala schedule for a five-week online Physics revision series, with each lesson topic and date.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "papers-et",
    title: "Engineering Technology poster",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/papers-et.webp",
    thumb: "images/portfolio/thumb/papers-et.webp",
    order: "Engineering Technology papers and tutes",
    description: "25 ET model papers and 17 lesson-wise tutes, with prices.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-2028-launch",
    title: "A/L Physics 2028 class launch",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-physics-2028-launch.webp",
    thumb: "images/portfolio/thumb/al-physics-2028-launch.webp",
    description: "Launch post for Sinhala- and English-medium A/L Physics classes, with a cut-out portrait and class locations.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "reel-chemistry-papers",
    title: "Chemistry papers video",
    categories: ["video", "education"],
    size: "Video, 0:15",
    video: "videos/reel-chemistry-papers.mp4",
    image: "images/portfolio/full/reel-chemistry-papers.webp",
    thumb: "images/portfolio/thumb/reel-chemistry-papers.webp",
    order: "Chemistry papers and tutes",
    description: "The Chemistry past papers and classified tutes, with the bundle price.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "reel-physics-papers",
    title: "Physics papers video",
    categories: ["video", "education"],
    size: "Video, 0:15",
    video: "videos/reel-physics-papers.mp4",
    image: "images/portfolio/full/reel-physics-papers.webp",
    thumb: "images/portfolio/thumb/reel-physics-papers.webp",
    order: "Physics past paper books",
    description: "The Physics past paper books, with the price for all 11.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "reel-science-papers",
    title: "Science papers video",
    categories: ["video", "education"],
    size: "Video, 0:15",
    video: "videos/reel-science-papers.mp4",
    image: "images/portfolio/full/reel-science-papers.webp",
    thumb: "images/portfolio/thumb/reel-science-papers.webp",
    order: "Science papers and books",
    description: "The Grade 11 Science model papers and target books, with the pack price.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-chemistry-2027-revision",
    title: "A/L Chemistry 2027 revision and paper class",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-chemistry-2027-revision.webp",
    thumb: "images/portfolio/thumb/al-chemistry-2027-revision.webp",
    description: "English-medium announcement with separate revision and paper class schedules and the venue.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-2027-paper-class",
    title: "A/L Physics 2027 paper class",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-physics-2027-paper-class.webp",
    thumb: "images/portfolio/thumb/al-physics-2027-paper-class.webp",
    description: "English-medium paper class announcement with twice-weekly times and a first-two-weeks-free offer.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-economics-2027-theory",
    title: "A/L Economics 2027 theory class",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-economics-2027-theory.webp",
    thumb: "images/portfolio/thumb/al-economics-2027-theory.webp",
    description: "Sinhala announcement for a new theory lesson, with the weekly day and time.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "ol-commerce-institute-poster",
    title: "O/L Commerce institute poster",
    categories: ["banners", "education"],
    size: "Poster, 3 × 4 ft",
    image: "images/portfolio/full/ol-commerce-institute-poster.webp",
    thumb: "images/portfolio/thumb/ol-commerce-institute-poster.webp",
    description: "Large-format poster for an institute's Commerce classes, with schedules for both grades and both mediums.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "land-clearing-flyer",
    title: "Land clearing and excavation flyer",
    categories: ["flyers", "business"],
    size: "A4 flyer",
    image: "images/portfolio/full/land-clearing-flyer.webp",
    thumb: "images/portfolio/thumb/land-clearing-flyer.webp",
    description: "English A4 flyer for a US contractor, covering services, equipment rental and contact numbers.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-chemistry-titration-class",
    title: "A/L Chemistry titration and redox class",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/al-chemistry-titration-class.webp",
    thumb: "images/portfolio/thumb/al-chemistry-titration-class.webp",
    description: "Square announcement for a revision and paper class, with a boxed date and the weekly times.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "ol-commerce-2026-sinhala",
    title: "O/L Commerce 2026 new classes",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/ol-commerce-2026-sinhala.webp",
    thumb: "images/portfolio/thumb/ol-commerce-2026-sinhala.webp",
    description: "Sinhala-medium post for Grade 10 and 11 Business and Accounting Studies classes, with times for each grade.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "ol-commerce-2026-english",
    title: "O/L Commerce 2026 new classes (English)",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/ol-commerce-2026-english.webp",
    thumb: "images/portfolio/thumb/ol-commerce-2026-english.webp",
    description: "English version of the Grade 10 and 11 class announcement, with weekend times.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "new-year-2026-commerce",
    title: "New Year 2026 greeting for students",
    categories: ["social", "business"],
    size: "Social media post",
    image: "images/portfolio/full/new-year-2026-commerce.webp",
    thumb: "images/portfolio/thumb/new-year-2026-commerce.webp",
    description: "New Year post for a Commerce teacher, with a short message to students.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "ol-commerce-paper-class",
    title: "O/L Commerce paper class",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/ol-commerce-paper-class.webp",
    thumb: "images/portfolio/thumb/ol-commerce-paper-class.webp",
    description: "Sinhala announcement for a syllabus-based paper class, with the start date and times for each grade.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-paper-class-flyer",
    title: "A/L Physics paper class flyer",
    categories: ["flyers", "education"],
    size: "A4 flyer",
    image: "images/portfolio/full/al-physics-paper-class-flyer.webp",
    thumb: "images/portfolio/thumb/al-physics-paper-class-flyer.webp",
    description: "A4 flyer for a twice-weekly English-medium paper class, with what each day covers.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-physics-two-day-paper-class",
    title: "A/L Physics two-day paper class",
    categories: ["flyers", "education"],
    size: "A4 flyer",
    image: "images/portfolio/full/al-physics-two-day-paper-class.webp",
    thumb: "images/portfolio/thumb/al-physics-two-day-paper-class.webp",
    description: "Simple A4 flyer setting out day one and day two of a paper class, with times and venue.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "ol-commerce-bookmark",
    title: "O/L Commerce bookmark",
    categories: ["flyers", "education"],
    size: "Bookmark, front and back",
    image: "images/portfolio/full/ol-commerce-bookmark.webp",
    thumb: "images/portfolio/thumb/ol-commerce-bookmark.webp",
    description: "Two-sided bookmark for a Commerce class, shown front and back as a mockup.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "institute-new-classes-2026",
    title: "Institute new classes 2026",
    categories: ["social", "education"],
    size: "Social media post",
    image: "images/portfolio/full/institute-new-classes-2026.webp",
    thumb: "images/portfolio/thumb/institute-new-classes-2026.webp",
    gallery: ["images/portfolio/full/institute-new-classes-2026-2.webp"],
    description: "Sinhala campaign for an institute's Grade 1 to 11 classes, in two layouts.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "sav-dansala",
    title: "Sav dansala post and banner",
    categories: ["social", "banners", "business"],
    size: "Post and 6 × 3 ft banner",
    image: "images/portfolio/full/sav-dansala.webp",
    thumb: "images/portfolio/thumb/sav-dansala.webp",
    gallery: ["images/portfolio/full/sav-dansala-2.webp"],
    description: "Sinhala community announcement for a sav dansala, as a square post and a wide banner.",
    year: "",
    featured: false,
    visible: true
  },
  {
    id: "al-chemistry-titration-a4",
    title: "A/L Chemistry titration and redox class (A4)",
    categories: ["flyers", "education"],
    size: "A4 flyer",
    image: "images/portfolio/full/al-chemistry-titration-a4.webp",
    thumb: "images/portfolio/thumb/al-chemistry-titration-a4.webp",
    description: "Earlier A4 version of the titration and redox class announcement.",
    year: "",
    featured: false,
    visible: false
  }
];

/* Filter buttons, in the order they appear.
   To add a category: add a line here, then use its id in a project's categories. */
window.PORTFOLIO_FILTERS = [
  { id: "all", label: "All" },
  { id: "social", label: "Social media" },
  { id: "video", label: "Videos & reels" },
  { id: "flyers", label: "Flyers & handbills" },
  { id: "banners", label: "Banners & large format" },
  { id: "covers", label: "Cover pages" },
  { id: "cards", label: "Business cards" },
  { id: "hospitality", label: "Restaurants & hotels" },
  { id: "education", label: "Education" },
  { id: "business", label: "Business & events" },
  { id: "typesetting", label: "Typesetting" }
];
