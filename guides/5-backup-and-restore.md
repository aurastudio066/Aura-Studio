# Backup and restore / Backup

**සිංහල:** සතියකට වතාවක් **Storage Management → Download backup** ඔබන්න. File එකේ customers ගේ විස්තර තියෙනවා, ඒ නිසා ආරක්ෂිත තැනක තියන්න. PDF files backup එකේ නැහැ. ඔබේ original PDF වල copy එකක් පරිගණකයේ තියාගන්න.

**English**

- **What the backup has:** customers, links, packages, categories, document list, settings, reading history, payments and the log.
- **What it does not have:** the PDF files and pages in Google Drive, admin accounts and APP_SECRET. Keep your own copies of the PDFs.
- **Make one:** Storage Management → Download backup. Once a week is sensible. The file has personal details, so keep it private.
- **Restore:** Storage Management → Restore from file. It replaces all present data. Make a new backup first.
- **Restored links work** only with the same APP_SECRET and the same Google Drive folder. Files that were deleted stay in the Drive bin for 30 days.
- **Second safety net:** Cloudflare D1 Time Travel can return the database to any minute in the last 7 days on the free plan. In a terminal: `npx wrangler d1 time-travel restore aura-document-hub --timestamp=...`
