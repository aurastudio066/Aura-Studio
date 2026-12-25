# පිහිටුවීමේ මාර්ගෝපදේශය (සිංහල)

**වියදම: $0. Card එකක් අවශ්‍ය නැහැ.** විනාඩි 40ක් විතර යයි. පරිගණකයක් භාවිත කරන්න.

කොටස් තුනක් තියෙනවා: ඔබේ website එක (GitHub), PDF තියෙන තැන (ඔබේ Google Drive), මැද ඉන්න ආරක්ෂකයා (Cloudflare).

## ඔබට අවශ්‍ය දේවල්

- ඔබේ GitHub account එක සහ [GitHub Desktop](https://desktop.github.com)
- Google account එකක්. **මේකටම අලුත් Google account එකක් හදාගන්න එක හොඳයි.** 15 GB Gmail සහ Photos එක්ක බෙදාගන්න ඕන නැහැ, ඔබේ පෞද්ගලික files වෙනම තියෙනවා.
- නොමිලේ හදන Cloudflare account එකක්

## 1. Files GitHub එකට දාන්න

1. මේ ZIP එක extract කරන්න.
2. GitHub Desktop එකෙන් **Aura-Studio** repository එක clone කරන්න.
3. Extract කළ `Aura-Studio` folder එක **ඇතුළේ තියෙන හැමදෙයක්ම** repository folder එකට copy කරන්න. "Replace" ඇහුවොත් හරි කියන්න. පරණ පිටු කිසිවක් වෙනස් වෙලා නැහැ.
4. **Commit to main**, ඊට පස්සේ **Push origin** ඔබන්න.

## 2. Google Drive සූදානම් කරන්න

1. [script.google.com](https://script.google.com) open කරන්න. **New project** ඔබන්න.
2. එතන තියෙන code එක මකන්න. ZIP එකේ `google-drive/Code.gs` file එක Notepad එකෙන් open කරලා, ඔක්කොම copy කරලා එතනට paste කරන්න. Save කරන්න.
3. උඩ තියෙන function list එකෙන් **setup** තෝරලා **Run** ඔබන්න.
4. Google අවසර ඉල්ලයි. ඔබේ account එක තෝරන්න. "Google hasn't verified this app" කියලා පෙන්නුවොත් **Advanced → Go to ... (unsafe)** ඔබන්න. මේ script එක ඔබේම එකක් නිසා තමයි එහෙම පෙන්නන්නේ. Drive අවසරය දෙන්න.
5. යට **Execution log** එකේ **CONNECTION KEY** එක පේනවා. ඒක copy කරගෙන ආරක්ෂිත තැනක තියාගන්න. කාටවත් දෙන්න එපා.
6. උඩ දකුණේ **Deploy → New deployment**. Type එකට **Web app** තෝරන්න.
   - Execute as: **Me**
   - Who has access: **Anyone**
7. **Deploy** ඔබලා **Web app URL** එක copy කරගන්න. ඒක `https://script.google.com/macros/s/` වලින් පටන් ගෙන `/exec` වලින් ඉවර වෙනවා.

"Anyone" දැම්මට files public වෙන්නේ නැහැ. Connection key එක නැතුව script එක කිසිම දෙයක් දෙන්නේ නැහැ.

## 3. Backend එක Cloudflare එකට දාන්න

1. [dash.cloudflare.com](https://dash.cloudflare.com) එකේ නොමිලේ account එකක් හදන්න.
2. **Workers & Pages → Create → Import a repository** ඔබලා GitHub එකේ **Aura-Studio** තෝරන්න.

| කොටුව | දාන්න ඕන දේ |
|---|---|
| Project name | `aura-document-hub` |
| Build command | හිස්ව තියන්න |
| Deploy command | `npx wrangler deploy` |
| Root directory (Advanced settings) | `backend` |

3. **Deploy** ඔබන්න.

**GitHub සම්බන්ධ නොකර කරන ක්‍රමය:** Aura Studio account එකේ මේ විදියට හැදුවා.

1. **Storage & databases → D1 → Create Database**, නම `aura-document-hub`.
2. **Workers & Pages → Create → Start with Hello World**, නම `aura-document-hub`.
3. Worker එකේ **Settings** එකේ: D1 binding එකක් (නම `DB`), variable එකක් (`SITE_URL` = `https://aurastudio066.github.io/Aura-Studio`), cron trigger එකක් (`0 21 * * *`).
4. **Edit code** ඔබලා තියෙන code එක මකලා `backend/dist/worker.js` එකේ සම්පූර්ණ code එක paste කරලා **Deploy** ඔබන්න. Backend එක update කරද්දී කරන්නෙත් මේ පියවර 4 විතරයි.

## 4. APP_SECRET එක දාන්න

1. Password manager එකකින් අකුරු 40ක random password එකක් හදලා save කරගන්න. මේක GitHub එකට දාන්න එපා. පසුව වෙනස් කරන්නත් එපා.
2. Cloudflare එකේ `aura-document-hub` Worker එක open කරලා **Settings → Variables and Secrets → Add**.
3. Type: **Secret**. Name: `APP_SECRET`. Value: ඒ password එක. **Deploy** ඔබන්න.
4. Worker address එක (`https://aura-document-hub.ඔබේ-නම.workers.dev`) browser එකේ open කරන්න. "being prepared" කිව්වොත් refresh කරන්න. `"ready":true` පේන්න ඕන.

## 5. Website එක සම්බන්ධ කරන්න

1. Repository folder එකේ `data/hub-config.js` එක Notepad එකෙන් open කරන්න.
2. `https://aura-document-hub.YOUR-NAME.workers.dev` වෙනුවට ඔබේ Worker address එක දාන්න. අන්තිමට `/` එපා.
3. Save, Commit, Push. විනාඩි 1–3ක් ඉන්න.

## 6. Admin account එක සහ Drive

1. `https://aurastudio066.github.io/Aura-Studio/admin/` open කරන්න.
2. APP_SECRET, නම, email, අලුත් password එකක් (අකුරු 12ක්වත්) දාන්න. පියවර 4 ඉවර වුණු ගමන් මේක කරන්න.
3. **Connect your Google Drive** කොටුවට පියවර 2 එකේ **Web app URL** එකයි **Connection key** එකයි දාලා **Connect** ඔබන්න.
4. **Security Settings → Two-step sign-in** on කරන්න. Google account එකෙත් 2-Step Verification on කරන්න. දෙකම ගොඩක් වැදගත්.

## 7. විකුණන්න කලින් පරීක්ෂා කරන්න

1. වැදගත් නැති PDF එකක් upload කරලා ඔබේ නමින් private link එකක් හදන්න.
2. ඔබේ phone එකෙන් open කරලා **Activate Access** ඔබන්න. පිටුවක් එන්න තත්පර 2–5ක් යන්න පුළුවන්.
3. ඒ link එකම වෙන phone එකකින් open කරන්න. **Access Denied** පෙන්නන්න ඕන.
4. **Revoke** ඔබන්න. පළමු phone එකේ document එක තත්පර 15ක් ඇතුළත වැහෙන්න ඕන.
5. iPhone එකකයි Android එකකයි දෙකේම බලන්න.

## ප්‍රශ්න ආවොත්

| ප්‍රශ්නය | විසඳුම |
|---|---|
| "Connect the backend" පේනවා | `data/hub-config.js` එකේ address එක දාලා push කරන්න. |
| "This address is not allowed" | `backend/wrangler.jsonc` එකේ `SITE_URL` එක ඔබේ website address එකමද බලන්න. |
| "refused the connection key" | Key එක සම්පූර්ණයෙන් copy කරලා ආයෙත් දාන්න. Script එකේ **setup** ආයෙත් Run කළොත් ඒ key එකම පෙන්නනවා. |
| "Google Drive is busy" | Script එකේ Deploy එකේ **Who has access: Anyone** ද බලන්න. හරි නම් ටිකකින් ආයෙත් බලන්න. |
| Deploy fail වෙලා D1 ගැන කියනවා | Cloudflare එකේ `aura-document-hub` කියලා D1 database එකක් අතින් හදලා, ඒකේ ID එක `wrangler.jsonc` එකේ `"database_name"` එකට පස්සේ `"database_id": "..."` විදියට දාලා ආයෙත් deploy කරන්න. |
| Admin password අමතකයි | Cloudflare → D1 → `aura-document-hub` → Console එකේ `DELETE FROM admins;` run කරලා වහාම `/admin/` එකෙන් ආයෙත් හදන්න. Documents මැකෙන්නේ නැහැ. |

Drive එකේ **Aura Studio private documents** folder එක share කරන්න, rename කරන්න, files මකන්න එපා.
