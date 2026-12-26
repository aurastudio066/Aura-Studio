/* Database schema. The Worker creates it by itself on the first request.
   Times are milliseconds (UTC). To change the schema later, add a new entry
   to MIGRATIONS. Never edit an entry that is already online. */
const V1 = `
CREATE TABLE admins (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pw_salt TEXT NOT NULL, pw_hash TEXT NOT NULL, totp TEXT, totp_on INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_login INTEGER);
CREATE TABLE admin_sessions (id_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE, pubkey TEXT NOT NULL, browser TEXT, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE categories (id TEXT PRIMARY KEY, parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE documents (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', category_id TEXT REFERENCES categories(id) ON DELETE SET NULL, status TEXT NOT NULL CHECK(status IN ('uploading','draft','active','inactive','archived')), version_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, number INTEGER NOT NULL, filename TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL, pages INTEGER NOT NULL, image_bytes INTEGER NOT NULL DEFAULT 0, upload_id TEXT, publish TEXT NOT NULL DEFAULT 'active', ready INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX versions_doc ON document_versions(document_id);
CREATE INDEX versions_sha ON document_versions(sha256);
CREATE TABLE upload_parts (version_id TEXT NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE, part INTEGER NOT NULL, etag TEXT NOT NULL, size INTEGER NOT NULL, PRIMARY KEY(version_id, part)) WITHOUT ROWID;
CREATE TABLE document_pages (version_id TEXT NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE, n INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY(version_id, n)) WITHOUT ROWID;
CREATE TABLE packages (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')), expires_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE package_documents (package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, sort INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(package_id, document_id)) WITHOUT ROWID;
CREATE TABLE customers (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')), payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','partial','paid','free')), notes TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE links (id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, token_enc TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','revoked')), mode TEXT NOT NULL DEFAULT 'auto' CHECK(mode IN ('auto','approval')), max_devices INTEGER NOT NULL DEFAULT 1, max_views INTEGER NOT NULL DEFAULT 0, expires_from TEXT NOT NULL DEFAULT 'creation' CHECK(expires_from IN ('creation','activation')), duration INTEGER, expires_at INTEGER, first_activated_at INTEGER, last_active_at INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX links_customer ON links(customer_id);
CREATE TABLE link_packages (link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE CASCADE, PRIMARY KEY(link_id, package_id)) WITHOUT ROWID;
CREATE TABLE link_documents (link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, PRIMARY KEY(link_id, document_id)) WITHOUT ROWID;
CREATE TABLE link_excluded (link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, PRIMARY KEY(link_id, document_id)) WITHOUT ROWID;
CREATE VIEW link_access AS
 SELECT x.link_id, x.document_id FROM (
  SELECT link_id, document_id FROM link_documents
  UNION
  SELECT lp.link_id, pd.document_id FROM link_packages lp JOIN packages p ON p.id=lp.package_id JOIN package_documents pd ON pd.package_id=p.id
   WHERE p.status='active' AND (p.expires_at IS NULL OR p.expires_at > CAST(unixepoch('subsec')*1000 AS INTEGER))
 ) x JOIN documents d ON d.id=x.document_id
 WHERE d.status='active' AND d.version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM link_excluded e WHERE e.link_id=x.link_id AND e.document_id=x.document_id);
`;
const V2 = `
CREATE TABLE devices (id TEXT PRIMARY KEY, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, pubkey TEXT NOT NULL, secret_hash TEXT, status TEXT NOT NULL CHECK(status IN ('pending','active','rejected','removed')), browser TEXT NOT NULL, os TEXT NOT NULL, reference TEXT NOT NULL, created_at INTEGER NOT NULL, activated_at INTEGER, last_active_at INTEGER, rekeyed_at INTEGER);
CREATE INDEX devices_link ON devices(link_id, status);
CREATE TABLE sessions (id_hash TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, net TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX sessions_link ON sessions(link_id);
CREATE INDEX sessions_device ON sessions(device_id);
CREATE TABLE codes (code_hash TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE, purpose TEXT NOT NULL, expires_at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE views (id TEXT PRIMARY KEY, code TEXT NOT NULL, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, customer_id TEXT NOT NULL, device_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, started_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, seconds INTEGER NOT NULL DEFAULT 0, last_page INTEGER NOT NULL DEFAULT 1);
CREATE INDEX views_link ON views(link_id, document_id);
CREATE INDEX views_time ON views(started_at);
CREATE INDEX views_customer ON views(customer_id);
CREATE TABLE progress (customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, last_page INTEGER NOT NULL DEFAULT 0, max_page INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, favourite INTEGER NOT NULL DEFAULT 0, opened_at INTEGER, PRIMARY KEY(customer_id, document_id)) WITHOUT ROWID;
CREATE TABLE bookmarks (customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, page INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(customer_id, document_id, page)) WITHOUT ROWID;
CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, type TEXT NOT NULL, actor TEXT NOT NULL DEFAULT 'customer', customer_id TEXT, link_id TEXT, document_id TEXT, device_id TEXT, detail TEXT NOT NULL DEFAULT '');
CREATE INDEX activity_at ON activity(at);
CREATE INDEX activity_customer ON activity(customer_id, at);
CREATE TABLE payments (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, amount INTEGER NOT NULL, method TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', paid_at INTEGER NOT NULL);
CREATE INDEX payments_customer ON payments(customer_id);
CREATE TABLE strips (text TEXT PRIMARY KEY, w INTEGER NOT NULL, h INTEGER NOT NULL, data TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE usage (month TEXT PRIMARY KEY, pages INTEGER NOT NULL, bytes INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE rate (key TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE page_rate (device_id TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE, m INTEGER NOT NULL, mn INTEGER NOT NULL, h INTEGER NOT NULL, hn INTEGER NOT NULL, d INTEGER NOT NULL, dn INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE drive_files (key TEXT PRIMARY KEY, file_id TEXT NOT NULL, size INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE TABLE thumbs (version_id TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
INSERT INTO counters VALUES('customer',0);
`;
/* Aura Income. Amounts are whole rupees. "items" is a list of {d: description, q: quantity, p: price}. */
const V3 = `
CREATE TABLE bills (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, items TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, issued_at INTEGER NOT NULL, due_at INTEGER, note TEXT NOT NULL DEFAULT '', void INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX bills_issued ON bills(issued_at);
CREATE TABLE bill_payments (id TEXT PRIMARY KEY, bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE, amount INTEGER NOT NULL, method TEXT NOT NULL DEFAULT '', paid_at INTEGER NOT NULL);
CREATE INDEX bill_payments_bill ON bill_payments(bill_id);
CREATE INDEX bill_payments_at ON bill_payments(paid_at);
CREATE TABLE expenses (id TEXT PRIMARY KEY, amount INTEGER NOT NULL, category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', spent_at INTEGER NOT NULL);
CREATE INDEX expenses_at ON expenses(spent_at);
`;
/* Money that came in without a bill, such as the total of an earlier month */
const V4 = `
CREATE TABLE other_income (id TEXT PRIMARY KEY, amount INTEGER NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', received_at INTEGER NOT NULL);
CREATE INDEX other_income_at ON other_income(received_at);
`;
/* Quotations, and the bills that are made again every month. next_month is the first month that has no bill yet, for example 2027-01. */
const V5 = `
CREATE TABLE quotes (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, items TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, issued_at INTEGER NOT NULL, valid_until INTEGER, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','accepted','declined')), bill_id TEXT, created_at INTEGER NOT NULL);
CREATE TABLE monthly (id TEXT PRIMARY KEY, name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, items TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, day INTEGER NOT NULL, due_days INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, next_month TEXT NOT NULL, created_at INTEGER NOT NULL);
`;
export const MIGRATIONS: string[] = [V1, V2, V3, V4, V5];
/* The same rule as the link_access view, for one document. It reads only a few rows, which matters because
   it runs for every page. Change both together; the tests check both. */
export const CAN_READ = (link: string, doc: string) => `(EXISTS(SELECT 1 FROM documents cd WHERE cd.id=${doc} AND cd.status='active' AND cd.version_id IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM link_excluded ce WHERE ce.link_id=${link} AND ce.document_id=${doc})
 AND (EXISTS(SELECT 1 FROM link_documents cl WHERE cl.link_id=${link} AND cl.document_id=${doc}) OR EXISTS(SELECT 1 FROM link_packages cp JOIN packages ck ON ck.id=cp.package_id JOIN package_documents cx ON cx.package_id=ck.id AND cx.document_id=${doc} WHERE cp.link_id=${link} AND ck.status='active' AND (ck.expires_at IS NULL OR ck.expires_at > CAST(unixepoch('subsec')*1000 AS INTEGER)))))`;
/* Parents before children: the order used by backup and restore. */
export const BACKUP_TABLES = ['settings', 'counters', 'strips', 'categories', 'documents', 'document_versions', 'document_pages', 'drive_files', 'thumbs', 'packages', 'package_documents', 'customers', 'links', 'link_packages', 'link_documents', 'link_excluded', 'devices', 'views', 'progress', 'bookmarks', 'payments', 'bills', 'bill_payments', 'expenses', 'other_income', 'quotes', 'monthly', 'usage', 'activity'];
