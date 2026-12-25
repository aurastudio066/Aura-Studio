# Setup guide (English)

**Cost: $0. No card is needed.** Allow about 40 minutes, on a computer.

There are three parts: your website (GitHub), the place for the PDFs (your Google Drive), and the guard between them (Cloudflare).

## What you need

- Your GitHub account and [GitHub Desktop](https://desktop.github.com)
- A Google account. **A new account just for this is best.** Its 15 GB is then not shared with your Gmail and Photos, and your own files stay separate
- A free Cloudflare account

## 1. Put the files in GitHub

1. Extract this ZIP and clone your **Aura-Studio** repository with GitHub Desktop.
2. Copy everything **inside** the extracted `Aura-Studio` folder into the repository folder. Accept "replace". None of your existing pages were changed.
3. Press **Commit to main**, then **Push origin**. There are about 250 new files, so use GitHub Desktop, not the website.

## 2. Prepare Google Drive

1. Open [script.google.com](https://script.google.com) and press **New project**.
2. Delete the code you see. Open `google-drive/Code.gs` from the ZIP in Notepad, copy all of it and paste it there. Save.
3. Choose **setup** in the list of functions at the top and press **Run**.
4. Google asks for permission. Choose your account. If it says "Google hasn't verified this app", press **Advanced → Go to ... (unsafe)**. It says this because the script is your own. Allow access to Drive.
5. The **Execution log** shows a **CONNECTION KEY**. Copy it and keep it safe.
6. Press **Deploy → New deployment**, choose the type **Web app**, and set Execute as: **Me**, Who has access: **Anyone**.
7. Press **Deploy** and copy the **Web app URL**. It ends with `/exec`.

"Anyone" does not make your files public. The script gives nothing without the connection key.

## 3. Deploy the backend to Cloudflare

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com).
2. **Workers & Pages → Create → Import a repository**, then choose **Aura-Studio**.

| Box | Value |
|---|---|
| Project name | `aura-document-hub` |
| Build command | leave empty |
| Deploy command | `npx wrangler deploy` |
| Root directory (Advanced settings) | `backend` |

3. Press **Deploy**.

**Without connecting GitHub:** the Aura Studio account was set up this way.

1. **Storage & databases → D1 → Create Database**, named `aura-document-hub`.
2. **Workers & Pages → Create → Start with Hello World**, named `aura-document-hub`.
3. In the Worker's **Settings**, add a D1 binding (`DB`), a variable (`SITE_URL` = `https://aurastudio066.github.io/Aura-Studio`) and a cron trigger (`0 21 * * *`).
4. Press **Edit code**, replace everything with the full text of `backend/dist/worker.js`, and press **Deploy**. To update the backend later, repeat only this step.

## 4. Add APP_SECRET

1. Make a random password of 40 characters in a password manager. Never put it in GitHub, and do not change it later.
2. Open the Worker, then **Settings → Variables and Secrets → Add**. Type: **Secret**. Name: `APP_SECRET`. Press **Deploy**.
3. Open the Worker address. If it says "being prepared", refresh. You should see `"ready":true`.

## 5. Connect the website

Put your Worker address in `data/hub-config.js`, with no `/` at the end. Save, commit, push, and wait 1 to 3 minutes.

## 6. Admin account and Drive

1. Open `https://aurastudio066.github.io/Aura-Studio/admin/`
2. Enter APP_SECRET, your name, email and a new password of at least 12 characters. Do this straight after step 4.
3. In **Connect your Google Drive**, enter the web app URL and the connection key.
4. Turn on **Security Settings → Two-step sign-in**, and 2-Step Verification on the Google account.

## 7. Test before you sell

1. Upload a PDF that is not important and make a private link in your own name.
2. Open it on your phone and press **Activate Access**. A page can take 2 to 5 seconds.
3. Open the same link on another phone. It must say **Access Denied**.
4. Press **Revoke**. The first phone must close the document within about 15 seconds.
5. Try both an iPhone and an Android phone.

## If something goes wrong

| Problem | Fix |
|---|---|
| "Connect the backend" | Put your address in `data/hub-config.js` and push. |
| "This address is not allowed" | `SITE_URL` in `backend/wrangler.jsonc` must be your website address. |
| "refused the connection key" | Copy the whole key again. Running **setup** again shows the same key. |
| "Google Drive is busy" | Check that the deployment says **Anyone**. If it does, try again in a moment. |
| Deploy fails and mentions D1 | Create a D1 database called `aura-document-hub`, add `"database_id": "..."` after `"database_name"` in `wrangler.jsonc`, and deploy again. |
| Forgotten admin password | Cloudflare → D1 → `aura-document-hub` → Console: run `DELETE FROM admins;` then set up again at `/admin/` at once. Documents stay. |

Do not share or rename the **Aura Studio private documents** folder in Drive, and do not delete files in it.

## Your own domain later

Change `SITE_URL` in `backend/wrangler.jsonc` and push. Registered customers must then activate again, so choose your domain before you start selling.
