import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BACKEND = join(ROOT, 'backend');
const API = 'http://127.0.0.1:4000/api/v1';
const WEB = 'http://127.0.0.1:3000';
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const results = [];

function rec(name, pass, evidence) {
  results.push({ name, pass, evidence });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${evidence}`);
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function absorbCookies(jar, res) {
  const raw = res.headers.getSetCookie?.() || [];
  for (const line of raw) {
    const part = line.split(';')[0];
    const eq = part.indexOf('=');
    if (eq > 0) jar[part.slice(0, eq)] = part.slice(eq + 1);
  }
}

async function req(path, { method = 'GET', body, jar, headers } = {}) {
  const res = await fetch(path.startsWith('http') ? path : `${API}${path}`, {
    method,
    headers: {
      connection: 'close',
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(jar && Object.keys(jar).length ? { cookie: cookieHeader(jar) } : {}),
      ...(headers || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  if (jar) absorbCookies(jar, res);
  const buf = Buffer.from(await res.arrayBuffer());
  return { res, buf, text: buf.toString('utf8'), status: res.status, headers: res.headers };
}

function unzipList(zipPath) {
  const out = spawnSync(GIT_BASH, ['-lc', `unzip -l '${zipPath.replace(/\\/g, '/')}'`], { encoding: 'utf8' });
  return `${out.stdout}\n${out.stderr}`;
}

function unzipExtract(zipPath, dest) {
  mkdirSync(dest, { recursive: true });
  const result = spawnSync(GIT_BASH, ['-lc', `unzip -o '${zipPath.replace(/\\/g, '/')}' -d '${dest.replace(/\\/g, '/')}'`], {
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
}

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function zipNames(listing) {
  return listing
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^\d+\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+\S+/.test(line))
    .map((line) => line.split(/\s+/).pop())
    .filter((name) => name && !name.endsWith('/'));
}

const SITE_SETTING_FIELDS = [
  'siteTitle',
  'siteSubtitle',
  'siteUrl',
  'defaultSeoDescription',
  'aboutContentMd',
  'footerText',
  'socialLinks',
  'updatedAt',
];

function sanitizeExportFilename(input) {
  const cleaned = String(input || '')
    .replace(/[^a-zA-Z0-9._-\u4e00-\u9fa5]/g, '-')
    .replace(/^[.-]+/, '')
    .replace(/[.-]+$/, '');
  return cleaned || 'untitled';
}
const OLD_EXPORT_FILES = ['categories.yaml', 'tags.yaml', 'settings.yaml', 'manifest.yaml'];

function mysql(sql) {
  const out = spawnSync(
    'docker',
    ['exec', 'blog_mvp_mysql', 'mysql', '-N', '-ublog_user', '-pblog_pass_change_me', 'blog_mvp', '-e', sql],
    { encoding: 'utf8' },
  );
  return `${out.stdout || ''}`.trim();
}

function startProdBackend(extraEnv) {
  return spawnSync(process.execPath, ['dist/main.js'], {
    cwd: BACKEND,
    encoding: 'utf8',
    timeout: 8000,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '4011',
      DATABASE_URL: 'mysql://blog_user:StrongDbPass_2026@127.0.0.1:3306/blog_mvp?charset=utf8mb4',
      JWT_SECRET: 'prod-jwt-secret-value-32chars-min',
      REVALIDATE_SECRET: 'prod-revalidate-secret-32chars-xx',
      COOKIE_SECURE: 'true',
      TRUSTED_PROXIES: '127.0.0.1,::1,172.28.0.0/24',
      DEFAULT_SITE_URL: 'https://blog.example.com',
      ADMIN_PASSWORD: 'ProdAdminPass_12',
      ...extraEnv,
    },
  });
}

async function main() {
  const jar = {};
  const unauth = await req('/admin/export');
  rec('未登录导出 401', unauth.status === 401, `status=${unauth.status}`);

  const login = await req('/auth/login', {
    method: 'POST',
    jar,
    body: { username: 'admin', password: 'ChangeMe_2026!' },
  });
  rec('管理员登录以便导出', login.status === 201 || login.status === 200, `status=${login.status}`);

  mysql("DELETE FROM posts WHERE slug='Hello World!';");
  mysql(
    "INSERT INTO posts (title, slug, summary, content_md, status, is_pinned, view_count, author_id, version, created_at, updated_at) SELECT 'Filename Sanitize', 'Hello World!', '', 'filename sanitize body', 'draft', 0, 0, id, 1, NOW(3), NOW(3) FROM users WHERE username='admin' LIMIT 1;",
  );

  const exported = await req('/admin/export', { jar });
  const zipPath = join(tmpdir(), `blog-export-v12-${Date.now()}.zip`);
  writeFileSync(zipPath, exported.buf);
  rec(
    '登录后导出 zip',
    exported.status === 200 && exported.headers.get('content-type')?.includes('zip') && exported.buf.length > 20,
    `status=${exported.status} type=${exported.headers.get('content-type')} bytes=${exported.buf.length}`,
  );

  const listing = unzipList(zipPath);
  const names = zipNames(listing);
  rec(
    '导出包含 README-EXPORT.md、site-settings.json、taxonomies.json',
    names.includes('README-EXPORT.md') && names.includes('site-settings.json') && names.includes('taxonomies.json'),
    listing.replace(/\s+/g, ' ').slice(0, 400),
  );
  rec(
    '导出包不含旧 yaml/manifest 文件名',
    OLD_EXPORT_FILES.every((name) => !names.includes(name) && !listing.includes(name)),
    `old=${OLD_EXPORT_FILES.filter((name) => listing.includes(name)).join(',') || 'none'}`,
  );

  const extractDir = join(tmpdir(), `blog-export-v12-${Date.now()}`);
  unzipExtract(zipPath, extractDir);
  const extractedFiles = walkFiles(extractDir);
  const extractedText = extractedFiles.map((file) => readFileSync(file, 'utf8')).join('\n');

  let settingsJson = null;
  let taxonomiesJson = null;
  let readme = '';
  try {
    settingsJson = JSON.parse(readFileSync(join(extractDir, 'site-settings.json'), 'utf8'));
  } catch (err) {
    settingsJson = { parseError: String(err) };
  }
  try {
    taxonomiesJson = JSON.parse(readFileSync(join(extractDir, 'taxonomies.json'), 'utf8'));
  } catch (err) {
    taxonomiesJson = { parseError: String(err) };
  }
  if (existsSync(join(extractDir, 'README-EXPORT.md'))) {
    readme = readFileSync(join(extractDir, 'README-EXPORT.md'), 'utf8');
  }
  const settingKeys = settingsJson && !settingsJson.parseError ? Object.keys(settingsJson) : [];
  rec(
    'site-settings.json 只含定稿字段',
    settingKeys.length === SITE_SETTING_FIELDS.length &&
      SITE_SETTING_FIELDS.every((key) => settingKeys.includes(key)) &&
      typeof settingsJson.updatedAt === 'string' &&
      settingsJson.updatedAt.length > 0,
    `keys=${settingKeys.join(',') || 'none'} updatedAt=${settingsJson?.updatedAt || 'missing'}`,
  );
  rec(
    'taxonomies.json 为 { categories, tags }',
    taxonomiesJson &&
      !taxonomiesJson.parseError &&
      Array.isArray(taxonomiesJson.categories) &&
      Array.isArray(taxonomiesJson.tags) &&
      Object.keys(taxonomiesJson).sort().join(',') === 'categories,tags',
    `keys=${taxonomiesJson && !taxonomiesJson.parseError ? Object.keys(taxonomiesJson).join(',') : 'parse-failed'}`,
  );
  rec(
    'README-EXPORT.md 记录导出时间、站点名、文章总数及各状态篇数',
    /导出时间:\s*\S+/.test(readme) &&
      /站点名:\s*.+/.test(readme) &&
      /文章总数:\s*\d+/.test(readme) &&
      /草稿:\s*\d+/.test(readme) &&
      /已发布:\s*\d+/.test(readme) &&
      /已归档:\s*\d+/.test(readme),
    readme.replace(/\s+/g, ' ').slice(0, 240),
  );

  const postFiles = names.filter((name) => /^posts\/(draft|published|archived)\/.+\.md$/.test(name));
  const postCount = Number(mysql('SELECT COUNT(*) FROM posts;') || '0');
  const slugRows = mysql("SELECT slug, status FROM posts ORDER BY id ASC;")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [slug, status] = line.split('\t');
      return { slug, status };
    });
  const frontmatterOk =
    postFiles.length === 0 ||
    postFiles.every((name) => {
      const text = readFileSync(join(extractDir, ...name.split('/')), 'utf8');
      return text.startsWith('---\n') && text.includes('\n---\n');
    });
  const slugNamed =
    slugRows.length === 0 ||
    slugRows.every((row) => names.includes(`posts/${row.status}/${sanitizeExportFilename(row.slug)}.md`));
  rec(
    '文章导出为 posts/<status>/<filename>.md 且含 yaml Frontmatter',
    postCount === 0 ? postFiles.length === 0 : postFiles.length === postCount && frontmatterOk && slugNamed,
    `posts=${postCount} files=${postFiles.join(',') || 'none'} frontmatter=${frontmatterOk} slugNamed=${slugNamed}`,
  );
  rec(
    '带空格或非法字符的文件名按定稿规则清洗',
    names.includes('posts/draft/Hello-World.md') &&
      !names.some((name) => name.includes('Hello World')) &&
      !names.some((name) => name.includes('Hello-World-')),
    `files=${postFiles.join(',') || 'none'}`,
  );

  const sensitive = ['password_hash', 'passwordHash', 'revoked_tokens', 'login_rate_limits', 'post_view_dedups', 'JWT_SECRET', 'REVALIDATE_SECRET'];
  const leaked = sensitive.filter((word) => extractedText.includes(word) || listing.includes(word));
  rec('导出包不含敏感词', leaked.length === 0, `leaked=${leaked.join(',') || 'none'}`);

  const weakJwt = startProdBackend({ JWT_SECRET: 'replace-with-at-least-32-chars-random-secret' });
  rec(
    '生产弱 JWT 拒绝启动',
    weakJwt.status !== 0 && /JWT_SECRET|weak|placeholder|production/i.test(`${weakJwt.stdout}\n${weakJwt.stderr}`),
    `status=${weakJwt.status} err=${(weakJwt.stderr || weakJwt.stdout || '').slice(0, 240)}`,
  );

  const weakCookie = startProdBackend({ COOKIE_SECURE: 'false' });
  rec(
    '生产 COOKIE_SECURE=false 拒绝启动',
    weakCookie.status !== 0 && /COOKIE_SECURE/i.test(`${weakCookie.stdout}\n${weakCookie.stderr}`),
    `status=${weakCookie.status} err=${(weakCookie.stderr || weakCookie.stdout || '').slice(0, 240)}`,
  );

  const home = await fetch(`${WEB}/`, { headers: { connection: 'close' } }).then((r) => r.text());
  rec(
    '首页含 OG/Twitter 与 canonical',
    home.includes('property="og:title"') && home.includes('name="twitter:card"') && home.includes('rel="canonical"'),
    `og=${home.includes('og:title')} twitter=${home.includes('twitter:card')} canonical=${home.includes('canonical')}`,
  );

  const robots = await fetch(`${WEB}/robots.txt`).then((r) => r.text());
  const sitemap = await fetch(`${WEB}/sitemap.xml`).then((r) => r.text());
  rec(
    'robots 与 sitemap 站点地址对齐',
    /Sitemap:\s*https?:\/\/\S+\/sitemap\.xml/i.test(robots) && sitemap.includes('<loc>'),
    robots.replace(/\s+/g, ' '),
  );

  const xss = await fetch(`${WEB}/posts/xss-test`).then((r) => r.text());
  rec(
    '文章页 TOC 使用 user-content- 锚点',
    xss.includes('目录') && /href="#user-content-[^"]+"/.test(xss),
    `toc=${xss.includes('目录')} anchors=${/href="#user-content-[^"]+"/.test(xss)}`,
  );
  rec(
    '无封面时不输出空 og:image 且 twitter 可降级',
    !xss.includes('og:image" content=""') && xss.includes('twitter:card'),
    `emptyOg=${xss.includes('og:image" content=""')} twitter=${(xss.match(/twitter:card" content="([^"]+)/) || [])[1]}`,
  );

  const publicPages = ['/', '/about', '/archives', '/search', '/posts/xss-test'];
  let localLeak = false;
  const leakEvidence = [];
  for (const path of publicPages) {
    const html = await fetch(`${WEB}${path}`).then((r) => r.text());
    if (html.includes('127.0.0.1:4000') || html.includes('backend:4000')) {
      localLeak = true;
      leakEvidence.push(path);
    }
  }
  rec('公开页不残留内部 API 地址', !localLeak, `leak=${leakEvidence.join(',') || 'none'}`);

  rec(
    '前台公开页去掉硬编码 slate 主色',
    !home.includes('text-slate-500') && !home.includes('border-slate-200'),
    `slateText=${home.includes('text-slate-500')} slateBorder=${home.includes('border-slate-200')}`,
  );

  mysql('DELETE FROM post_tags; DELETE FROM posts;');
  const emptyExport = await req('/admin/export', { jar });
  const emptyZipPath = join(tmpdir(), `blog-export-v12-empty-${Date.now()}.zip`);
  writeFileSync(emptyZipPath, emptyExport.buf);
  const emptyListing = unzipList(emptyZipPath);
  const emptyNames = zipNames(emptyListing);
  const emptyExtract = join(tmpdir(), `blog-export-v12-empty-${Date.now()}`);
  unzipExtract(emptyZipPath, emptyExtract);
  const emptyReadme = existsSync(join(emptyExtract, 'README-EXPORT.md'))
    ? readFileSync(join(emptyExtract, 'README-EXPORT.md'), 'utf8')
    : '';
  rec(
    '0 篇文章仍输出含 README-EXPORT.md、site-settings.json、taxonomies.json 的合法 zip',
    emptyExport.status === 200 &&
      emptyExport.buf.length > 20 &&
      emptyExport.buf[0] === 0x50 &&
      emptyExport.buf[1] === 0x4b &&
      emptyNames.includes('README-EXPORT.md') &&
      emptyNames.includes('site-settings.json') &&
      emptyNames.includes('taxonomies.json') &&
      emptyNames.every((name) => !name.startsWith('posts/')) &&
      OLD_EXPORT_FILES.every((name) => !emptyListing.includes(name)) &&
      /文章总数:\s*0/.test(emptyReadme),
    `status=${emptyExport.status} bytes=${emptyExport.buf.length} names=${emptyNames.join(',')}`,
  );

  rmSync(extractDir, { recursive: true, force: true });
  rmSync(zipPath, { force: true });
  rmSync(emptyExtract, { recursive: true, force: true });
  rmSync(emptyZipPath, { force: true });

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    for (const f of failed) console.log(`FAILED: ${f.name} :: ${f.evidence}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
