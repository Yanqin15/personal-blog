import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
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

  const exported = await req('/admin/export', { jar });
  const zipPath = join(tmpdir(), `blog-export-v12-${Date.now()}.zip`);
  writeFileSync(zipPath, exported.buf);
  rec(
    '登录后导出 zip',
    exported.status === 200 && exported.headers.get('content-type')?.includes('zip') && exported.buf.length > 20,
    `status=${exported.status} type=${exported.headers.get('content-type')} bytes=${exported.buf.length}`,
  );

  const listing = unzipList(zipPath);
  rec(
    '导出包含分类标签与设置',
    listing.includes('categories.yaml') && listing.includes('tags.yaml') && listing.includes('settings.yaml'),
    listing.replace(/\s+/g, ' ').slice(0, 400),
  );

  const extractDir = join(tmpdir(), `blog-export-v12-${Date.now()}`);
  unzipExtract(zipPath, extractDir);
  const extractedText = ['categories.yaml', 'tags.yaml', 'settings.yaml', 'manifest.yaml']
    .filter((name) => existsSync(join(extractDir, name)))
    .map((name) => readFileSync(join(extractDir, name), 'utf8'))
    .join('\n');
  const postsDir = join(extractDir, 'posts');
  rec('导出包含 posts 目录或零文章仍合法', existsSync(postsDir) || listing.includes('settings.yaml'), `postsDir=${existsSync(postsDir)}`);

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

  rmSync(extractDir, { recursive: true, force: true });
  rmSync(zipPath, { force: true });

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
