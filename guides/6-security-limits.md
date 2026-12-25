# What the security can and cannot do

## The honest part first

**No website can fully stop screenshots, screen recording or a photo taken with another phone.** Anyone who can see a page can copy what they see. This system makes copying slow and visible, and puts the customer's name on every copy. Do not promise anyone 100% protection.

**සිංහල:** Screenshot, screen recording, වෙන phone එකකින් ගන්න photo එකක් සම්පූර්ණයෙන් නවත්තන්න කිසිම website එකකට බැහැ. මේ system එක copy කරන එක අමාරු කරනවා, හැම copy එකකම පාරිභෝගිකයාගේ නම තියෙනවා.

## What is enforced on the server

These cannot be turned off from a customer's browser.

- The original PDF stays in a private folder in your Google Drive. Only a signed-in administrator can download it. No Drive link is ever sent to a customer.
- Every page request checks the link, the customer, the expiry, the browser, the session and that the document is still assigned.
- The watermark is blended into the page pixels by your Google script before the page is sent. It is not a layer that can be removed with browser tools.
- Links have 256 random bits. The database holds only a hash, plus an encrypted copy so you can share the link again. The encrypted copy is useless without APP_SECRET.
- First activation is one database statement, so two browsers cannot both take the last place.
- Opening a link never activates it. Only the button does. The secret part comes after `#`, so WhatsApp and Facebook preview robots never receive it.
- Limits on pages for each minute, hour and day slow down bulk copying.

## What only discourages

Hiding pages when printing, blocking Ctrl+P, Ctrl+S, right-click, copying and dragging. A technical person can get around these. They then have pictures with a name on them.

## Browser lock

- On activation, the browser makes a private key that websites cannot export, and signs every request with it. A copied link, address or session number does not work elsewhere.
- **This identifies a browser, not a phone.** Clearing data, reinstalling or changing browser removes the key. You then press Reset browsers.
- Someone with full control of the computer could copy a whole browser profile, or let a friend use the unlocked device. "Reading from two networks at once" in the log can be a sign, but also happens when a phone moves from Wi-Fi to mobile data.
- **Safari** deletes stored keys after 7 days of browser use without a visit to the site. Because GitHub Pages and Cloudflare are different sites, cookies between them are blocked in Safari. So the backend keeps its own HttpOnly cookie, set during a one-second redirect at activation, and "Restore my access" uses it. If Safari also deletes that cookie, you must reset the browser.

## Things to know

- **Your Google account is now part of the lock.** Whoever can sign in to it can open every PDF. Use a separate account with a strong password and 2-Step Verification. If Google suspends the account, reading stops, so keep your own copies of the PDFs.
- The connection key lets a program read and mark the files. It is stored encrypted in the database. If it leaks, open the script in Google, delete `KEY` in Project Settings → Script properties, run **setup** again and connect again.
- The small covers in the library carry the brand mark, not the customer's name. They are 250 pixels wide, too small to read.
- When you revoke access, the server refuses the next page at once. A page that is already on the screen closes within about 15 seconds.
- The dashboard address is not secret. It is protected by your password, limits on wrong attempts and two-step sign-in. **Turn on two-step sign-in.**
- All your GitHub Pages sites share one address, `aurastudio066.github.io`, and so share browser storage. Do not publish code you do not trust in any repository on that account.
- GitHub Pages cannot send security headers, so the two private pages set their rules inside the page and refuse to run inside a frame.
- Your repository is public. The code can be read, but it holds no secret, no PDF and no customer data. Keep it that way: `.gitignore` already blocks PDFs and secret files.
- Customer names, numbers and activity are personal data. The log is deleted after 180 days (you can change this). Network addresses are stored only as a coded value.
- There are no Firebase or storage "security rules" files, because nothing can reach the database or storage from outside. Only the Worker can, and it checks every call.
