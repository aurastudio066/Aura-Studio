# Testing report

Tested on 25 December 2026 with synthetic PDFs and invented customers, on the files in this ZIP.

| Test group | Passed | Failed |
|---|---|---|
| Backend with Google Drive storage | 33 | 0 |
| The same tests with Cloudflare R2 storage | 32 | 0 |
| Full system in a real browser (Chromium), Google Drive storage | 58 | 0 |
| Original portfolio, 9 pages on computer and phone size | 18 | 0 |

## Checked on the live website, 25 December 2026

One 3-page test PDF, the real Cloudflare Worker and the real Google Drive:

- Upload finished in 7.3 seconds
- A link for a customer with a Sinhala name was created and activated in one browser
- The first page appeared about 5 seconds after opening, with the Sinhala name in the watermark
- The same link in a second browser: Access Denied
- After Revoke, the open document closed by itself within about 12 seconds

Found and fixed: Chrome filled the saved admin email and password into the Google Drive form.

## Not tested yet

1. **Many customers reading at once.** Only one reader was tested on the live system.
2. **Real iPhone Safari and real Android phones.** Phone sizes were simulated in Chromium. "Safari deletes the key" was simulated by deleting the key.
3. **A large batch of large PDFs on the live system.** 35 files were tested only with the stand-in for Google.
4. **A real WhatsApp link preview.** Tested by sending the same kinds of requests. None activated a link.
5. **Publishing the new pages on GitHub Pages**, and many customers reading at the same moment.
6. **Your own PDFs.** Old Sinhala fonts such as FM Abhaya should appear correctly when they are embedded in the PDF. Check a few with the preview before sharing.

Section 7 of the setup guide has a short list to check these.

## Backend tests

- Upload 35 documents, with duplicate detection, retry and file checks
- A large PDF (20 MB) is stored in parts and comes back byte for byte
- One private link opens all 35 documents, without any login
- Another customer sees only their 5 documents, and cannot reach the others
- A second browser with the same link is refused, and learns nothing
- Twenty browsers activate at the same moment: exactly one wins
- Opening the link or a preview robot does not activate it
- A copied session number, or a stolen device number, is useless without the browser key
- Revoking, suspending and expiry stop the next page at once
- Suspending a customer blocks every link they have
- Access time can start at the first activation
- Admin reset lets a new phone in and shuts the old one out
- Reissuing makes the old link useless
- Documents can be added to and removed from a live link
- Approval mode: nothing opens until the administrator approves the reference
- View limits count openings, not pages
- Every page carries the personal watermark, and customers never get the clean page
- A Sinhala name is drawn from its saved strip
- Responses are never cached, and other websites cannot call the backend
- Fast page collecting is stopped and recorded
- Reading progress, bookmarks and favourites are kept
- Safari support: the same browser can renew a lost key with its HttpOnly cookie, a copy of the link cannot
- Replacing a PDF keeps the link working and the old version can come back
- Admin API: closed to strangers and customers, and setup works only once
- Admin sign in: wrong passwords are limited, and two-step codes work
- Customers: CSV rows, phone numbers and customer numbers
- Tokens are never stored in plain text
- Backup and restore bring everything back
- Damaged and hostile input gets a clean answer
- Dashboard, analytics and storage totals add up; nightly cleaning is safe
- Without APP_SECRET nothing runs
- Google Drive: wrong keys are refused, short failures are reported, and nobody gets a clean page
- The fast page rule and the list rule always agree, in 400 random situations

To be sure the tests are real, safety checks were removed one at a time: the signature, the browser limit, page ownership, expiry, document assignment, cover permission and revoked packages. The tests failed each time, as they should.

## Browser tests

The website and backend ran on two different sites, as they will on GitHub Pages and Cloudflare.

- Admin set-up and first sign-in
- Google Drive connected, wrong key refused
- Categories added
- 35 PDFs uploaded in one batch on an unreliable connection 50 s, 202 page uploads, dropped 11
- Damaged PDF gets a clear message
- Package with 35 documents
- Duplicate PDF detected
- One link for 35 documents, token only after #
- WhatsApp message ready with link and count
- Welcome screen asks for no login
- Activation opens the library 35 documents, address /view/
- Backend cookie is HttpOnly and Secure, none on the website
- First page appears 1.8 s with a 0.5 s Google delay
- Reader shows marked pages, never a PDF
- Only nearby pages load 2 of 20
- Jump to page
- Zoom and next page keep the place
- Ctrl+P and Ctrl+S are stopped with a message
- Reading place is kept after a print attempt
- Right-click is blocked
- No page picture is left in the page as a normal image
- No document data in localStorage or caches
- The browser key cannot be exported
- Progress and bookmark are remembered
- Bookmark list
- Second browser sees Access Denied and no document data
- Restore does nothing for a stranger
- The registered browser reopens the same link
- The registered browser can also open /view/ without the link
- Same browser restores access after its key is deleted (Safari case)
- Second customer sees only 5 documents
- Phone page has no sideways overflow
- Revoking closes an open reader 12.4 s
- Approval mode: customer enters by itself after approval reference CMT-PVM
- No script errors on any page
- Wrong admin password refused
- Admin stays signed in after reload
- CSV import: good rows added, bad row reported
- Customer export, safe for Excel
- Customer edited
- Payment recorded
- Watermark settings saved
- Security settings saved
- WhatsApp message without {link} is refused
- Large scanned PDF: 79 MB, 120 pages 29 s
- Original PDF comes back unchanged for the admin
- PDF replaced, old version kept
- Document deleted
- Bulk action on 3 documents
- Backup file has data and no admin passwords
- Restore brings the deleted customer back
- Categories can be reordered
- Activity CSV export
- Four real browsers press Activate together: one enters 1 of 4
- After a reset, a new browser can activate
- The old browser is now refused
- Logout
- No script errors

The printed page was completely white, with no text in it.

## Original portfolio

All 319 original files are byte for byte the same as in your GitHub repository on 25 December 2026. Pictures of all nine pages were compared, and the menu, links and prices were checked. No page links to the admin or the private library.

Google Fonts could not be loaded on the test computer, so the exact look of Jost and Manrope on the two new pages was not checked. They use the same font link as your other pages.

## Run the backend tests yourself

With Node 22.18 or newer: `cd backend`, then `npm test`.
