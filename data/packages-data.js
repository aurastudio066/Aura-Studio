/* =========================================================
   AURA STUDIO — BUILD YOUR OWN SOCIAL MEDIA PACKAGE
   Customers choose what they need each month and send it to
   you on WhatsApp. No prices are shown: you reply with a price.

   platforms  Pages they can choose. on: true = already ticked
   amounts    Things they choose a number of.
              start = the number shown first, max = the highest allowed
   extras     Optional things they can tick
   ========================================================= */

window.PACKAGE_BUILDER = {
  platforms: [
    { name: "Facebook", on: true },
    { name: "Instagram", on: false },
    { name: "TikTok", on: false }
  ],
  amounts: [
    { one: "post design", many: "post designs", title: "Post designs", start: 8, max: 60 },
    { one: "short video", many: "short videos", title: "Short videos", start: 2, max: 30 }
  ],
  extras: [
    { name: "Captions and hashtags", on: true },
    { name: "Promotional designs", on: false },
    { name: "Campaign creatives", on: false }
  ]
};
