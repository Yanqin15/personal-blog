import { createHash } from 'node:crypto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const BACKUP_DIR = join(ROOT, 'backups');
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const MYSQL = 'blog_mvp_mysql';
const DRILL_DB = 'blog_restore_drill';
const evidence = [];

function rec(line) {
  evidence.push(line);
  console.log(line);
}

function toBashPath(p) {
  return p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
}

function bash(script, env = {}) {
  const result = spawnSync(GIT_BASH, ['-lc', script], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    throw new Error(`bash failed: ${script}\n${result.stdout}\n${result.stderr}`);
  }
  return (result.stdout || '').trim();
}

function mysql(sql, database = '') {
  const db = database ? ` ${database}` : '';
  return execFileSync(
    'docker',
    ['exec', MYSQL, 'mysql', '-N', '--default-character-set=utf8mb4', '-ublog_user', '-pblog_pass_change_me', ...(database ? [database] : []), '-e', sql],
    { encoding: 'utf8' },
  ).trim();
}

function mysqlRoot(sql) {
  return execFileSync(
    'docker',
    ['exec', MYSQL, 'mysql', '-N', '-uroot', '-proot_pass_change_me', '-e', sql],
    { encoding: 'utf8' },
  ).trim();
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function listFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) listFiles(full, acc);
    else if (name !== '.gitkeep') acc.push(full);
  }
  return acc;
}

async function main() {
  if (!existsSync(GIT_BASH)) throw new Error('Git Bash not found');
  mkdirSync(BACKUP_DIR, { recursive: true });

  rec(`drill start ${new Date().toISOString()}`);
  rec(`using Git Bash: ${GIT_BASH}`);

  const sourcePosts = mysql('SELECT COUNT(*) FROM posts', 'blog_mvp');
  const sourceCats = mysql('SELECT COUNT(*) FROM categories', 'blog_mvp');
  const sourceTags = mysql('SELECT COUNT(*) FROM tags', 'blog_mvp');
  const sourceSettings = mysql('SELECT site_title, site_url FROM site_settings WHERE id=1', 'blog_mvp');
  rec(`source counts posts=${sourcePosts} categories=${sourceCats} tags=${sourceTags} settings=${sourceSettings}`);

  const backupOut = bash('bash deploy/scripts/backup.sh');
  const batch = backupOut.split(/\r?\n/).filter(Boolean).at(-1);
  rec(`backup batch=${batch}`);
  rec(`backup stdout=\n${backupOut}`);

  const dbFile = join(BACKUP_DIR, `db_${batch}.sql.gz`);
  const uploadsFile = join(BACKUP_DIR, `uploads_${batch}.tar.gz`);
  const manifest = join(BACKUP_DIR, `manifest_${batch}.sha256`);
  if (!existsSync(dbFile) || !existsSync(uploadsFile) || !existsSync(manifest)) {
    throw new Error('backup artifacts missing');
  }
  rec(`artifact sizes db=${statSync(dbFile).size} uploads=${statSync(uploadsFile).size}`);

  const check = bash(`cd backups && sha256sum -c manifest_${batch}.sha256`);
  rec(`sha256 check:\n${check}`);

  mysqlRoot(`DROP DATABASE IF EXISTS ${DRILL_DB}; CREATE DATABASE ${DRILL_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON ${DRILL_DB}.* TO 'blog_user'@'%'; FLUSH PRIVILEGES;`);
  rec(`created empty database ${DRILL_DB}`);

  const restoreUploads = mkdtempSync(join(tmpdir(), 'blog-restore-uploads-'));
  bash(`UPLOAD_DIR='${toBashPath(restoreUploads)}' MYSQL_DATABASE=${DRILL_DB} bash deploy/scripts/restore.sh ${batch}`);
  rec(`restored into ${DRILL_DB} and ${restoreUploads}`);

  const restoredPosts = mysql('SELECT COUNT(*) FROM posts', DRILL_DB);
  const restoredCats = mysql('SELECT COUNT(*) FROM categories', DRILL_DB);
  const restoredTags = mysql('SELECT COUNT(*) FROM tags', DRILL_DB);
  const restoredSettings = mysql('SELECT site_title, site_url FROM site_settings WHERE id=1', DRILL_DB);
  rec(`restored counts posts=${restoredPosts} categories=${restoredCats} tags=${restoredTags} settings=${restoredSettings}`);
  if (restoredPosts !== sourcePosts || restoredCats !== sourceCats || restoredTags !== sourceTags) {
    throw new Error('restored taxonomy/post counts mismatch');
  }
  if (restoredSettings !== sourceSettings) throw new Error('restored settings mismatch');

  const sourceUploads = listFiles(join(ROOT, 'backend', 'uploads'));
  const restoredFiles = listFiles(restoreUploads);
  rec(`upload files source=${sourceUploads.length} restored=${restoredFiles.length}`);
  const sourceHashes = sourceUploads.map((file) => sha256File(file)).sort();
  const restoredHashes = restoredFiles.map((file) => sha256File(file)).sort();
  if (sourceHashes.join(',') !== restoredHashes.join(',')) {
    throw new Error('upload hashes mismatch');
  }
  rec(`upload sha256 matched count=${sourceHashes.length}`);

  const adminHash = mysql('SELECT password_hash FROM users WHERE username=\'admin\' LIMIT 1', DRILL_DB);
  if (!adminHash.startsWith('$2')) throw new Error('admin password hash missing after restore');

  const bcrypt = await import(pathToFileURL(join(ROOT, 'backend', 'node_modules', 'bcryptjs', 'index.js')).href);
  const compare = bcrypt.default?.compareSync || bcrypt.compareSync;
  const loginOk = compare('ChangeMe_2026!', adminHash);
  rec(`admin password verify after restore=${loginOk}`);
  if (!loginOk) throw new Error('admin login hash check failed');

  const envText = readFileSync(join(ROOT, 'backend', '.env'), 'utf8');
  const fileEnv = {};
  for (const line of envText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    fileEnv[trimmed.slice(0, eq)] = trimmed.slice(eq + 1).replace(/^"|"$/g, '');
  }
  const child = spawn(process.execPath, ['dist/main.js'], {
    cwd: join(ROOT, 'backend'),
    env: {
      ...process.env,
      ...fileEnv,
      NODE_ENV: 'development',
      PORT: '4010',
      DATABASE_URL: 'mysql://blog_user:blog_pass_change_me@127.0.0.1:3306/blog_restore_drill?charset=utf8mb4',
      COOKIE_SECURE: 'false',
    },
    stdio: 'ignore',
    windowsHide: true,
  });
  let healthy = false;
  for (let i = 0; i < 30; i++) {
    try {
      const health = await fetch('http://127.0.0.1:4010/api/v1/health');
      if (health.ok) {
        healthy = true;
        break;
      }
    } catch {
      // retry
    }
    await sleep(400);
  }
  rec(`restore db backend healthy=${healthy}`);
  if (!healthy) {
    child.kill();
    throw new Error('restore db backend failed to start');
  }
  const login = await fetch('http://127.0.0.1:4010/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'ChangeMe_2026!' }),
  });
  rec(`admin login against restored db status=${login.status}`);
  child.kill();
  if (login.status !== 201 && login.status !== 200) throw new Error('admin login against restored db failed');

  const oldStamp = new Date(Date.now() - 16 * 24 * 3600 * 1000);
  const oldDb = join(BACKUP_DIR, 'db_19990101-000000.sql.gz');
  const oldUploads = join(BACKUP_DIR, 'uploads_19990101-000000.tar.gz');
  const oldManifest = join(BACKUP_DIR, 'manifest_19990101-000000.sha256');
  writeFileSync(oldDb, 'old-db');
  writeFileSync(oldUploads, 'old-uploads');
  writeFileSync(oldManifest, 'old-manifest');
  utimesSync(oldDb, oldStamp, oldStamp);
  utimesSync(oldUploads, oldStamp, oldStamp);
  utimesSync(oldManifest, oldStamp, oldStamp);
  rec('created fake backups older than 14 days');

  const rotateOut = bash('bash deploy/scripts/backup.sh');
  rec(`rotation backup stdout=\n${rotateOut}`);
  const oldGone = !existsSync(oldDb) && !existsSync(oldUploads) && !existsSync(oldManifest);
  rec(`old backups cleaned=${oldGone}`);
  if (!oldGone) throw new Error('old backups were not rotated');

  mysqlRoot(`DROP DATABASE IF EXISTS ${DRILL_DB};`);
  rec(`dropped temporary database ${DRILL_DB}`);
  rmSync(restoreUploads, { recursive: true, force: true });
  rec('removed temporary upload restore directory');
  rec('DRILL_OK');
  writeFileSync(join(BACKUP_DIR, 'drill-evidence.txt'), evidence.join('\n') + '\n');
}

main().catch((err) => {
  console.error(err);
  try {
    mysqlRoot(`DROP DATABASE IF EXISTS ${DRILL_DB};`);
  } catch {
    // ignore
  }
  process.exit(1);
});
