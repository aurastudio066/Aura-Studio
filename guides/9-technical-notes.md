# Technical notes for a developer

```
index.html, papers.html, css/, js/, images/ ...   the original portfolio, not changed
admin/index.html   view/index.html                built pages for the document hub
secure/                                           built scripts, styles and PDF.js files
data/hub-config.js                                the backend address
hub-source/                                       React + TypeScript source of the two pages
backend/                                          Cloudflare Worker, D1 schema, tests
google-drive/Code.gs                              built Google Apps Script: private files and watermark
```

**Stack.** React 19, TypeScript, Lucide icons and PDF.js 6 for the pages, bundled with esbuild. A Cloudflare Worker with no runtime dependencies and D1 (SQLite). Files are in the owner's Google Drive through an Apps Script web app, or in R2 when a `FILES` bucket is set. `store.ts` holds both.

**Differences from the first brief.** The final brief asked for GitHub Pages with Cloudflare, so Firebase is not used. Vite, Tailwind and Framer Motion are not used: the pages load the portfolio's own `css/tokens.css` and `css/glass.css`, which keeps one design in one place.

**Request signing.** `POST` with a `text/plain` body avoids a CORS preflight for each call. Body: `{"a":{"i":session,"t":time,"s":signature},"d":"<json>"}`. Uploads put a 4-byte length and this header before the file. The ECDSA P-256 signature covers path, time, SHA-256 of the data and SHA-256 of the file. Times more than 90 seconds off are refused; the client then uses the server clock.

**Free plan.** Heavy work stays out of the Worker: the watermark runs in Google, files pass through as base64 text without being read, and the browser stretches the admin password (PBKDF2, 600,000 rounds) before sending it.

**Page flow.** The admin browser renders each PDF page to a 1600 px JPEG. The Worker sends it to the script, which saves it in Drive. For each view the Worker checks permission, then asks the script for the page with the customer's details. In the script, `jpeg.ts` decodes only the coefficients, blends the mark into the 8×8 blocks it touches and leaves the others as they were.

**Run it on your computer** (Node 22.18 or newer, nothing to install):

```
cd backend
npm test          # 65 tests: 33 with Drive, 32 with R2
npm run local     # the full system at http://localhost:8080/Aura-Studio/
```

**Change the pages:** `cd hub-source`, `npm install`, `npm run build`, then commit `admin/`, `view/`, `secure/` and `google-drive/`. If `Code.gs` changed, paste it into Google again and choose Deploy → Manage deployments → Edit → New version.

**Change the database:** add an entry to `MIGRATIONS` in `backend/src/schema.ts`. The Worker applies it on the next request. `schema.sql` is a copy for reading.

**Useful places:** permission checks `reader.ts` (`guard`, `page`), the rule for who sees what: the SQL view `link_access` in `schema.ts`, admin operations `admin.ts`.
