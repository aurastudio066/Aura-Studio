# Aura Income (ආදායම් app එක)

Address: `https://aurastudio066.github.io/Aura-Studio/income/`. Sign in with your admin email and password.

**Income** සහ **Secure PDF** දැන් එකම app එකේ tabs දෙකක්. `/admin/` සහ `/income/` දෙකෙන්ම ඒ app එකම open වෙනවා. / Income and Secure PDF are two tabs of one app. Both addresses open it: `/income/` starts on Income, `/admin/` starts on the tab you used last.

## සිංහල

1. **Icon එක දාගන්න:** computer එකේ උඩ **⋮ → Install as an app**. iPhone එකේ Safari **Share → Add to Home Screen**. Android එකේ Chrome menu එකෙන් **Install app**.
2. **පළමු වතාවට:** **⋮ → Details on your bills** එකේ phone number එකයි bank account එකයි දාන්න. Bank විස්තර පේන්නේ ගෙවලා ඉවර නැති bills වල විතරයි.
3. **Bill එකක්:** **New bill** → customer ගේ නම, වැඩේ, මිල. සල්ලි දීලා නම් **Paid in full**, නැත්නම් දුන්න ගාණ විතරක් දාන්න. **Make bill** ඔබපු ගමන් bill එකේ පින්තූරය හැදෙනවා.
   **Typing වැඩ:** **Typing** තෝරලා භාෂාව (Sinhala, English හරි Tamil) එකක් තෝරන්න. ඒකේ පිටු ගණනයි (Pages) පිටුවක මිලයි (One page) දාන්න. එකතුව ඉබේම හැදෙනවා. පළමු වතාවේ දාපු මිල මතක තියෙනවා. එක customer කෙනෙකුට විතරක් වෙනස් මිලක් දාන්නත් පුළුවන්; ඒක හැමදාටම ඕන නම් **Use this price next time too** tick කරන්න. Printing වගේ වෙන වැඩ **Add a line** එකෙන්.
4. **Sample එක සහ bill එක යවන්න:** bill එකේ **Add sample** ඔබලා sample file එක දාලා **Send sample and bill**. ගෙවලා නැති bill එකේ රතු **NOT PAID** seal එක තියෙනවා. Phone එකේ පින්තූරයත් එක්කම යනවා. Computer එකේ පින්තූරය copy වෙලා chat එක open වෙනවා, `Ctrl+V` ඔබලා දාන්න. **JPG** සහ **PDF** විදියටත් ගන්න පුළුවන්.
5. **සල්ලි ලැබුණාම:** bill එක open කරලා **Record a payment**. සම්පූර්ණයෙන් ගෙව්වම bill එක රවුම් රතු **PAID, THANK YOU** seal එකක් තියෙන **Receipt** එකක් වෙනවා. **Add original** ඔබලා original file එක දාලා **Send original and receipt**.
6. **වියදම්:** **Expenses → Add expense**.
7. **මාසික report:** **Report → Download Excel**.
8. **පහුගිය මාස වල ආදායම:** **⋮ → Paste a list of income**. මාසයේ නම, ඊළඟට පේළියකට එක ගාණ බැගින්. ඉස්සරහට `-` දැම්මොත් වියදමක්. එකම ලැයිස්තුව දෙපාරක් දැම්මත් දෙපාරක් ගණන් වෙන්නේ නෑ.
9. **Quotation (වැඩේට කලින් මිල):** **Bills → Quotations → New quotation**. හදලා **Send quotation**. Customer හා කිව්වම ඒක open කරලා **Customer agreed, make the bill** ඔබන්න. Quotation එක ආදායමට ගණන් වෙන්නේ නෑ.
10. **මාසික bills:** **Bills → Monthly → New monthly bill**. වැඩේ, මිල, මාසේ දවස එක පාරක් දාන්න. ඒ දවස ආවම **Overview** එකේ උඩින්ම පේනවා: **Make bill** ඔබලා යවන්න, නැත්නම් **Skip**. ඉබේ කිසි දෙයක් යවන්නේ නෑ. හදපු bill එකක **Repeat every month** ඔබලත් පටන් ගන්න පුළුවන්.

Backup එකට මේවාත් අයිතියි: admin එකේ **Storage Management → Download backup**.

Icon එකක් විතරක් ඇති: `/admin/` එකේ **Secure PDF** tab එකේ වම් menu එකේ **Install as an app**. Tabs දෙකම ඒකේ තියෙනවා.

## English

- A typing bill has one language, with its pages and the price of a page. The usual price of a page is saved the first time, and changes only when "Use this price for ... next time too" is ticked.
- The app needs the internet. The data is in the same private Cloudflare database as the document hub.
- Income is counted on the day the money is received, not on the day of the bill.
- Payments recorded on the admin **Payments** page are also counted, under "Tutes and PDF packs".
- A cancelled bill, and any money recorded on it, is not counted. It can be brought back.
- Bill and quotation numbers are never used twice.
- A quotation becomes a bill only once, and each month of a monthly bill gives one bill, also when the button is pressed on two devices.
- After changing `backend/src`, build the single file again and paste `backend/dist/worker.js` in the Cloudflare editor.
