# Aura Income (ආදායම් app එක)

Address: `https://aurastudio066.github.io/Aura-Studio/income/`. Sign in with your admin email and password.

## සිංහල

1. **Icon එක දාගන්න:** computer එකේ උඩ **⋮ → Install as an app**. iPhone එකේ Safari **Share → Add to Home Screen**. Android එකේ Chrome menu එකෙන් **Install app**.
2. **පළමු වතාවට:** **⋮ → Details on your bills** එකේ phone number එකයි bank account එකයි දාන්න. Bank විස්තර පේන්නේ ගෙවලා ඉවර නැති bills වල විතරයි.
3. **Bill එකක්:** **New bill** → customer ගේ නම, වැඩේ, මිල. සල්ලි දීලා නම් **Paid in full**, නැත්නම් දුන්න ගාණ විතරක් දාන්න. **Make bill** ඔබපු ගමන් bill එකේ පින්තූරය හැදෙනවා.
4. **යවන්න:** **Send on WhatsApp**. Phone එකේ පින්තූරයත් එක්කම යනවා. Computer එකේ පින්තූරය copy වෙලා chat එක open වෙනවා, `Ctrl+V` ඔබලා දාන්න. **JPG** සහ **PDF** විදියටත් ගන්න පුළුවන්.
5. **ඉතුරු සල්ලි ලැබුණාම:** bill එක open කරලා **Record a payment**. සම්පූර්ණයෙන් ගෙව්වම bill එක **Receipt** එකක් වෙනවා.
6. **වියදම්:** **Expenses → Add expense**.
7. **මාසික report:** **Report → Download Excel**.

Backup එකට මේවාත් අයිතියි: admin එකේ **Storage Management → Download backup**.

Document admin එකත් app එකක් විදියට දාගන්න පුළුවන්: `/admin/` එකේ වම් menu එකේ **Install as an app**.

## English

- The app needs the internet. The data is in the same private Cloudflare database as the document hub.
- Income is counted on the day the money is received, not on the day of the bill.
- Payments recorded on the admin **Payments** page are also counted, under "Tutes and PDF packs".
- A cancelled bill, and any money recorded on it, is not counted. It can be brought back.
- Bill numbers are never used twice.
- After changing `backend/src`, build the single file again and paste `backend/dist/worker.js` in the Cloudflare editor.
