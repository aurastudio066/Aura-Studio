/* The same tests again, with Cloudflare R2 in place of Google Drive. */
import { spawnSync } from 'node:child_process';
process.exit(spawnSync(process.execPath, ['--no-warnings', '--test', new URL('hub.test.ts', import.meta.url).pathname], { stdio: 'inherit', env: { ...process.env, FILES_IN: 'r2' } }).status ?? 1);
