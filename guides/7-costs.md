# Cost: $0 a month

Prices and limits were checked on the official pages on 25 December 2026. No card is needed.

| Part | Service | Free amount |
|---|---|---|
| Website | GitHub Pages | Free for a public repository |
| PDF files and watermark | Google Drive and Google Apps Script | 15 GB, shared with Gmail and Photos in the same account |
| Permissions and browser lock | Cloudflare Workers | 100,000 requests a day, 10 ms of processing for each |
| Database | Cloudflare D1 | 5 GB in total, 500 MB for one database, 5 million rows read and 100,000 written a day |

## Will it be enough?

**Storage.** 35 PDFs of 15 MB and 20 pages use about 0.8 GB: 0.5 GB of originals and 0.25 GB of page pictures. 500 PDFs use about 11 GB. Customers use no storage, because each page is marked when it is opened.

**Reading.** One page needs one request and about 2 written rows. One minute of reading adds 4 requests and about 9 rows. If each page is read for about a minute, the free amount covers roughly **9,000 pages a day**. The database write limit is reached first.

**Processing.** A page took 2 to 3 ms of Worker time on the test computer. The limit is 10 ms.

**What happens at the limit?** Reading stops until 5:30 am in Sri Lanka, when Cloudflare starts a new day. Nothing is charged.

## What is slower than a paid version

- Google needs time to mark each page. Expect about 2 to 5 seconds for the first page. The reader loads the next pages early to hide this. The real time can only be measured with your account.
- Google limits how many scripts one account can run at the same moment. If many customers open pages in the same second, some wait and the reader tries again by itself.
- Google can change its free limits at any time. Watch the first weeks.

## If you grow

Move to Cloudflare Workers Paid ($5 a month, about Rs. 1,670) with R2 storage. Pages are then faster, and customers can read far more. The code for this is already inside: see the R2 line in `backend/wrangler.jsonc`. Documents must be uploaded again after the change, because the files move to a different place. Links and customers stay.

Sources: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [Google storage](https://support.google.com/drive/answer/9312312), [Apps Script limits](https://developers.google.com/apps-script/guides/services/quotas)
