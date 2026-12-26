import { spawn, execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BACKEND = join(ROOT, 'backend');
const ENV_PATH = join(BACKEND, '.env');
const UPLOAD_DIR = join(BACKEND, 'uploads');
const LOG_DIR = join(BACKEND, 'logs');
const BACKEND_LOG = join(LOG_DIR, 'selftest-backend.log');
const API = 'http://127.0.0.1:4000/api/v1';
const WEB = 'http://127.0.0.1:3000';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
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

async function req(path, { method = 'GET', body, jar, headers, rawBody } = {}) {
  const url = path.startsWith('http') ? path : `${API}${path}`;
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: {
          connection: 'close',
          ...(body && !rawBody ? { 'content-type': 'application/json' } : {}),
          ...(jar && Object.keys(jar).length ? { cookie: cookieHeader(jar) } : {}),
          ...(headers || {}),
        },
        body: rawBody ? rawBody : body ? JSON.stringify(body) : undefined,
        redirect: 'manual',
      });
      if (jar) absorbCookies(jar, res);
      const buf = Buffer.from(await res.arrayBuffer());
      const text = buf.toString('utf8');
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      return { res, text, json, status: res.status, buf, headers: res.headers };
    } catch (err) {
      lastError = err;
      const code = err?.cause?.code || err?.code || err?.message;
      console.error(`req retry ${attempt}/4 ${url} ${code}`);
      await sleep(300 * attempt);
    }
  }
  throw lastError;
}

async function fetchTextRetry(url, attempts = 5) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    const started = Date.now();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      return await res.text();
    } catch (err) {
      lastError = err;
      console.error(`fetch retry ${i + 1}/${attempts} ${url} ${Date.now() - started}ms ${err.cause?.code || err.message}`);
      await sleep(1000);
    }
  }
  throw lastError;
}

function readEnv() {
  return readFileSync(ENV_PATH, 'utf8');
}

function writeEnvValue(key, value) {
  const src = readEnv();
  const line = `${key}=${value}`;
  if (new RegExp(`^${key}=`, 'm').test(src)) {
    writeFileSync(ENV_PATH, src.replace(new RegExp(`^${key}=.*$`, 'm'), line));
  } else {
    writeFileSync(ENV_PATH, `${src.trimEnd()}\n${line}\n`);
  }
}

function mysql(sql) {
  return execSync(
    `docker exec blog_mvp_mysql mysql -N -ublog_user -pblog_pass_change_me blog_mvp -e ${JSON.stringify(sql)}`,
    { encoding: 'utf8' },
  );
}

function clearLocks() {
  mysql('DELETE FROM login_rate_limits;');
}

function pidsOnPort(port) {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique"`,
      { encoding: 'utf8' },
    );
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^\d+$/.test(s))
      .map(Number);
  } catch {
    return [];
  }
}

async function waitHealth(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${API}/health`);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await sleep(400);
  }
  return false;
}

async function stopBackend() {
  for (const pid of pidsOnPort(4000)) {
    try {
      process.kill(pid);
    } catch {
      // ignore
    }
  }
  const start = Date.now();
  while (Date.now() - start < 10000 && pidsOnPort(4000).length) {
    await sleep(200);
  }
}

async function startBackend() {
  mkdirSync(LOG_DIR, { recursive: true });
  if (!existsSync(BACKEND_LOG)) writeFileSync(BACKEND_LOG, '');
  const logFd = openSync(BACKEND_LOG, 'a');
  const child = spawn('node', ['dist/main.js'], {
    cwd: BACKEND,
    detached: true,
    stdio: ['ignore', logFd, logFd],
    windowsHide: true,
  });
  child.unref();
  const ok = await waitHealth();
  if (!ok) throw new Error('backend failed to start');
}

async function restartBackend() {
  await stopBackend();
  await startBackend();
}

function listUploadFiles(dir = UPLOAD_DIR, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) listUploadFiles(full, acc);
    else if (name !== '.gitkeep') acc.push(full);
  }
  return acc;
}

function png1x1() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
}
function jpg1x1() {
  return Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aLGS6YMREhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGAhGH/wAALCAABAAEBAREA/8QAHwAAAQABAAAAAAAAAAAAAAAAAAxAAEBCAMFBQQEAAAAAAAAAAAAAAAAAACx/9k=',
    'base64',
  );
}
function gif1x1() {
  return Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
}
function webp1x1() {
  return Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
}

async function upload(jar, filename, buf, mime) {
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type: mime || 'application/octet-stream' }), filename);
  return req('/admin/uploads/image', { method: 'POST', jar, rawBody: fd });
}

async function login(jar) {
  clearLocks();
  const res = await req('/auth/login', {
    method: 'POST',
    jar,
    body: { username: 'admin', password: 'ChangeMe_2026!' },
  });
  if (!(res.status === 200 || res.status === 201) || !jar.admin_token) {
    throw new Error(`login failed ${res.status} ${res.text}`);
  }
  return res;
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
}

async function withChrome(fn) {
  const port = 9222 + Math.floor(Math.random() * 200);
  const userData = join(tmpdir(), `blog-v11-chrome-${Date.now()}`);
  mkdirSync(userData, { recursive: true });
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userData}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true },
  );
  try {
    let version = null;
    for (let i = 0; i < 40; i++) {
      try {
        version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
        break;
      } catch {
        await sleep(150);
      }
    }
    if (!version?.webSocketDebuggerUrl) throw new Error('chrome cdp not ready');
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });
    const browser = new Cdp(ws);
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    const pageWs = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      pageWs.addEventListener('open', resolve);
      pageWs.addEventListener('error', reject);
    });
    const page = new Cdp(pageWs);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Network.enable');
    const api = {
      async goto(url) {
        await page.send('Page.navigate', { url });
        await sleep(800);
      },
      async eval(expression) {
        const result = await page.send('Runtime.evaluate', {
          expression,
          awaitPromise: true,
          returnByValue: true,
        });
        if (result.exceptionDetails) {
          throw new Error(result.exceptionDetails.text || 'eval failed');
        }
        return result.result?.value;
      },
      async waitFor(expression, timeoutMs = 10000) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          const ok = await api.eval(`Boolean(${expression})`);
          if (ok) return true;
          await sleep(200);
        }
        return false;
      },
      async setCookie(name, value) {
        await page.send('Network.setCookie', {
          name,
          value,
          url: WEB,
          path: '/',
        });
      },
      async setViewport(width, height) {
        await page.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: width <= 400,
        });
      },
    };
    await fn(api);
    pageWs.close();
    ws.close();
  } finally {
    chrome.kill();
  }
}

async function main() {
  mkdirSync(LOG_DIR, { recursive: true });
  writeFileSync(BACKEND_LOG, '');
  if (!(await waitHealth(5000))) {
    await startBackend();
  }
  clearLocks();

  // ---------- 1. persistence across restart ----------
  const jar = {};
  await login(jar);
  const oldCookie = { ...jar };
  const logout = await req('/auth/logout', { method: 'POST', jar });
  rec('登出成功以便重启后重放', logout.status < 300, `status=${logout.status}`);
  await restartBackend();
  const replay = await req('/admin/posts', {
    method: 'POST',
    jar: oldCookie,
    body: { title: 'replay-v11', contentMd: 'x' },
  });
  rec('登出后重启后端旧 Cookie 写接口仍 401', replay.status === 401, `status=${replay.status} body=${replay.text}`);

  const failJar = {};
  for (let i = 0; i < 5; i++) {
    await req('/auth/login', {
      method: 'POST',
      jar: failJar,
      body: { username: 'admin', password: 'wrong-password' },
    });
  }
  const locked = await req('/auth/login', {
    method: 'POST',
    jar: failJar,
    body: { username: 'admin', password: 'wrong-password' },
  });
  rec('锁定后第 6 次 429', locked.status === 429, `status=${locked.status}`);
  await restartBackend();
  const lockedAgain = await req('/auth/login', {
    method: 'POST',
    jar: failJar,
    body: { username: 'admin', password: 'ChangeMe_2026!' },
  });
  rec('429 锁定后重启仍 429', lockedAgain.status === 429, `status=${lockedAgain.status} body=${lockedAgain.text}`);
  clearLocks();

  await login(jar);
  const viewPost = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '阅读持久化',
      slug: `view-persist-${Date.now()}`,
      contentMd: 'view persist body',
      status: 'published',
    },
  });
  const viewSlug = viewPost.json.slug;
  const viewJar = {};
  const firstView = await req(`/posts/${viewSlug}/views`, {
    method: 'POST',
    jar: viewJar,
    headers: { 'user-agent': 'v11-persist-ua' },
  });
  rec('阅读首次 +1', firstView.json?.counted === true, `counted=${firstView.json?.counted} viewCount=${firstView.json?.viewCount}`);
  await restartBackend();
  const secondView = await req(`/posts/${viewSlug}/views`, {
    method: 'POST',
    jar: viewJar,
    headers: { 'user-agent': 'v11-persist-ua' },
  });
  rec(
    '阅读 +1 后重启 30 分钟内同访客不重复计数',
    secondView.json?.counted === false && secondView.json?.viewCount === firstView.json?.viewCount,
    `counted=${secondView.json?.counted} before=${firstView.json?.viewCount} after=${secondView.json?.viewCount}`,
  );

  // ---------- 2. trusted proxies ----------
  writeEnvValue('TRUSTED_PROXIES', '""');
  await restartBackend();
  clearLocks();
  let last = null;
  for (let i = 1; i <= 5; i++) {
    last = await req('/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'wrong-password' },
      headers: { 'x-forwarded-for': `198.51.100.${i}` },
    });
  }
  const sixthForged = await req('/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: 'wrong-password' },
    headers: { 'x-forwarded-for': '198.51.100.99' },
  });
  rec(
    'TRUSTED_PROXIES 为空时伪造不同 X-Forwarded-For 第 6 次 429',
    last.status === 401 && sixthForged.status === 429,
    `fifth=${last.status} sixth=${sixthForged.status}`,
  );

  writeEnvValue('TRUSTED_PROXIES', '"127.0.0.1,::1"');
  await restartBackend();
  clearLocks();
  for (let i = 0; i < 5; i++) {
    await req('/auth/login', {
      method: 'POST',
      body: { username: 'ipa_user', password: 'wrong-password' },
      headers: { 'x-forwarded-for': '203.0.113.10' },
    });
  }
  const lockA = await req('/auth/login', {
    method: 'POST',
    body: { username: 'ipa_user', password: 'wrong-password' },
    headers: { 'x-forwarded-for': '203.0.113.10' },
  });
  const tryB = await req('/auth/login', {
    method: 'POST',
    body: { username: 'ipb_user', password: 'wrong-password' },
    headers: { 'x-forwarded-for': '203.0.113.11' },
  });
  rec(
    'TRUSTED_PROXIES 开启后 IP A 锁定不影响 IP B',
    lockA.status === 429 && tryB.status === 401,
    `A=${lockA.status} B=${tryB.status}`,
  );

  await login(jar);
  const shared = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '双 IP 阅读',
      slug: `view-ab-${Date.now()}`,
      contentMd: 'ab body',
      status: 'published',
    },
  });
  const slugAB = shared.json.slug;
  const viewA = await req(`/posts/${slugAB}/views`, {
    method: 'POST',
    headers: { 'x-forwarded-for': '203.0.113.10', 'user-agent': 'ua-a' },
  });
  const viewB = await req(`/posts/${slugAB}/views`, {
    method: 'POST',
    headers: { 'x-forwarded-for': '203.0.113.11', 'user-agent': 'ua-b' },
  });
  rec(
    'IP A 与 IP B 访问同一文章各 +1',
    viewA.json?.counted === true && viewB.json?.counted === true && viewB.json?.viewCount === viewA.json?.viewCount + 1,
    `A=${JSON.stringify(viewA.json)} B=${JSON.stringify(viewB.json)}`,
  );

  clearLocks();
  for (let i = 0; i < 5; i++) {
    await req('/auth/login', {
      method: 'POST',
      body: { username: 'xff_user', password: 'wrong-password' },
      headers: { 'x-forwarded-for': '9.9.9.9, 203.0.113.1' },
    });
  }
  const identRight = await req('/auth/login', {
    method: 'POST',
    body: { username: 'xff_right', password: 'wrong-password' },
    headers: { 'x-forwarded-for': '203.0.113.1' },
  });
  const identLeft = await req('/auth/login', {
    method: 'POST',
    body: { username: 'xff_left', password: 'wrong-password' },
    headers: { 'x-forwarded-for': '9.9.9.9' },
  });
  rec(
    '伪造 X-Forwarded-For: 9.9.9.9, 203.0.113.1 识别为 203.0.113.1',
    identRight.status === 429 && identLeft.status === 401,
    `right=${identRight.status} left=${identLeft.status}`,
  );

  writeEnvValue('TRUSTED_PROXIES', '"127.0.0.1,::1"');
  await restartBackend();
  clearLocks();

  // ---------- 3. revalidate failure ----------
  const mock = createServer((req, res) => {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false }));
  });
  await new Promise((resolve) => mock.listen(4010, '127.0.0.1', resolve));
  writeEnvValue('FRONTEND_INTERNAL_URL', '"http://127.0.0.1:4010"');
  await restartBackend();
  await login(jar);
  const created = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '缓存失败仍保存',
      slug: `cache-warn-${Date.now()}`,
      contentMd: 'cache body',
      status: 'published',
    },
  });
  const logText = existsSync(BACKEND_LOG) ? readFileSync(BACKEND_LOG, 'utf8') : '';
  rec(
    'revalidate 返 500 时保存仍成功且 revalidated false',
    (created.status === 200 || created.status === 201) &&
      created.json?.revalidated === false &&
      created.json?.cacheWarning === '保存已成功，前台页面将在 60 秒内自动同步',
    `status=${created.status} revalidated=${created.json?.revalidated} warning=${created.json?.cacheWarning}`,
  );
  rec(
    '后端 revalidate 失败日志含 attempts:3',
    /"attempts":3/.test(logText) && /revalidate_failed/.test(logText),
    logText.split(/\r?\n/).filter((l) => l.includes('revalidate_failed')).slice(-2).join(' | ') || 'no log',
  );

  let toastSeen = false;
  try {
    await withChrome(async (page) => {
      await page.goto(`${WEB}/admin/login`);
      await page.eval(`
        const inputs = [...document.querySelectorAll('input')];
        const user = inputs.find(i => i.type !== 'password') || inputs[0];
        const pass = inputs.find(i => i.type === 'password');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(user, 'admin');
        user.dispatchEvent(new Event('input', { bubbles: true }));
        setter.call(pass, 'ChangeMe_2026!');
        pass.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('button[type="submit"], button').click();
      `);
      await page.waitFor(`location.pathname.startsWith('/admin') && !location.pathname.includes('login')`, 8000);
      await page.goto(`${WEB}/admin/posts/${created.json.id}`);
      await page.waitFor(`document.querySelector('textarea')`, 8000);
      await page.eval(`
        const ta = document.querySelector('textarea');
        ta.value = ta.value + ' toast';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('button[type="submit"]').click();
      `);
      toastSeen = await page.waitFor(
        `document.body.innerText.includes('保存已成功，前台页面将在 60 秒内自动同步')`,
        8000,
      );
    });
  } catch (err) {
    toastSeen = false;
    rec('前端 sonner 警告 Toast', false, String(err));
  }
  if (!results.some((r) => r.name === '前端 sonner 警告 Toast')) {
    rec('前端 sonner 警告 Toast', toastSeen, `toastSeen=${toastSeen}`);
  }

  mock.close();
  writeEnvValue('FRONTEND_INTERNAL_URL', '"http://127.0.0.1:3000"');
  await restartBackend();
  clearLocks();

  // ---------- 4. uploads ----------
  const unauthUp = await upload({}, 'a.png', png1x1(), 'image/png');
  rec('未登录上传 401', unauthUp.status === 401, `status=${unauthUp.status}`);
  await login(jar);
  const beforeFail = new Set(listUploadFiles());
  const okPng = await upload(jar, 'ok.png', png1x1(), 'image/png');
  const okJpg = await upload(jar, 'ok.jpg', jpg1x1(), 'image/jpeg');
  const okWebp = await upload(jar, 'ok.webp', webp1x1(), 'image/webp');
  const okGif = await upload(jar, 'ok.gif', gif1x1(), 'image/gif');
  const uploaded = [okPng, okJpg, okWebp, okGif];
  rec(
    '合法 PNG/JPG/WebP/GIF 均 201',
    uploaded.every((r) => r.status === 201 && r.json?.url && r.json?.mimeType),
    uploaded.map((r) => `${r.status}:${r.json?.mimeType}:${r.json?.url}`).join(' | '),
  );
  let staticOk = true;
  let staticEvidence = [];
  for (const item of uploaded) {
    if (!item.json?.url) {
      staticOk = false;
      continue;
    }
    const viaApi = await fetch(`http://127.0.0.1:4000${item.json.url}`);
    const viaWeb = await fetch(`${WEB}${item.json.url}`);
    const nosniff = viaApi.headers.get('x-content-type-options');
    staticEvidence.push(`api=${viaApi.status}/${nosniff} web=${viaWeb.status}`);
    if (viaApi.status !== 200 || viaWeb.status !== 200 || nosniff !== 'nosniff') staticOk = false;
  }
  rec('上传文件 /uploads 可访问且含 nosniff', staticOk, staticEvidence.join(' ; '));

  const tooBig = await upload(jar, 'big.png', Buffer.alloc(6 * 1024 * 1024, 1), 'image/png');
  const svg = await upload(jar, 'x.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml');
  const txt = await upload(jar, 'x.txt', Buffer.from('hello text'), 'text/plain');
  const evil = await upload(jar, 'evil.png', Buffer.from('this is not a png'), 'image/png');
  rec(
    '6MB / svg / txt / 文本改名 evil.png 全部 400',
    [tooBig, svg, txt, evil].every((r) => r.status === 400),
    `big=${tooBig.status}:${tooBig.json?.message} svg=${svg.status} txt=${txt.status} evil=${evil.status}`,
  );
  rec(
    '超限映射 400 且提示 5 MB',
    tooBig.status === 400 && String(tooBig.json?.message || '').includes('5 MB'),
    `status=${tooBig.status} message=${tooBig.json?.message} code=${tooBig.json?.code}`,
  );
  const afterFail = listUploadFiles().filter((f) => !beforeFail.has(f) && !uploaded.some((u) => f.replace(/\\/g, '/').endsWith(u.json.url.replace('/uploads/', ''))));
  const dirty = listUploadFiles().filter((f) => {
    const norm = f.replace(/\\/g, '/');
    return /evil|big\.png|x\.svg|x\.txt/i.test(norm);
  });
  rec('失败上传磁盘无脏文件', dirty.length === 0, `dirty=${dirty.join(',') || 'none'} extra=${afterFail.length}`);

  const traversal = await upload(jar, '../../evil.png', png1x1(), 'image/png');
  rec(
    '../../evil.png 返回 UUID 路径且无穿越',
    traversal.status === 201 &&
      /^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/i.test(traversal.json?.url || '') &&
      !String(traversal.json?.url || '').includes('..'),
    `status=${traversal.status} url=${traversal.json?.url}`,
  );

  // ---------- 5. drafts via Chrome ----------
  await withChrome(async (page) => {
    await page.goto(`${WEB}/admin/login`);
    await page.eval(`
      const inputs = [...document.querySelectorAll('input')];
      const user = inputs.find(i => i.type !== 'password') || inputs[0];
      const pass = inputs.find(i => i.type === 'password');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(user, 'admin');
      user.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(pass, 'ChangeMe_2026!');
      pass.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('button[type="submit"], button').click();
    `);
    const loggedIn = await page.waitFor(`location.pathname.startsWith('/admin') && !location.pathname.includes('/login')`, 10000);
    rec('浏览器登录后台', loggedIn, `loggedIn=${loggedIn}`);

    await page.goto(`${WEB}/admin/posts/new`);
    await page.waitFor(`document.querySelector('textarea')`, 8000);
    await page.eval(`
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const title = document.querySelector('input[placeholder="标题"]');
      setter.call(title, '草稿恢复标题');
      title.dispatchEvent(new Event('input', { bubbles: true }));
      const ta = document.querySelector('textarea');
      const tset = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      tset.call(ta, '草稿恢复正文-UNIQUE-NEW');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    `);
    await sleep(2600);
    await page.goto(`${WEB}/admin/posts/new`);
    const banner = await page.waitFor(`document.body.innerText.includes('检测到未保存的本地草稿')`, 8000);
    rec('输入停 2.5s 刷新出现恢复横幅', banner, `banner=${banner}`);
    await page.eval(`
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('恢复草稿'))?.click();
    `);
    await sleep(400);
    const restored = await page.eval(`
      ({
        title: document.querySelector('input[placeholder="标题"]').value,
        body: document.querySelector('textarea').value
      })
    `);
    rec(
      '恢复后 100% 还原',
      restored?.title === '草稿恢复标题' && restored?.body === '草稿恢复正文-UNIQUE-NEW',
      JSON.stringify(restored),
    );
    await page.eval(`document.querySelector('button[type="submit"]').click()`);
    await sleep(1500);
    const afterSaveBanner = await page.eval(`document.body.innerText.includes('检测到未保存的本地草稿')`);
    rec('保存后横幅消失', afterSaveBanner === false, `banner=${afterSaveBanner}`);

    const postA = await req('/admin/posts', {
      method: 'POST',
      jar,
      body: { title: '草稿隔离A', slug: `draft-a-${Date.now()}`, contentMd: 'aaa', status: 'draft' },
    });
    const postB = await req('/admin/posts', {
      method: 'POST',
      jar,
      body: { title: '草稿隔离B', slug: `draft-b-${Date.now()}`, contentMd: 'bbb', status: 'draft' },
    });
    await page.goto(`${WEB}/admin/posts/${postA.json.id}`);
    await page.waitFor(`document.querySelector('textarea')`, 8000);
    await page.eval(`
      const ta = document.querySelector('textarea');
      const tset = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      tset.call(ta, 'draft-only-A');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    `);
    await sleep(2600);
    await page.goto(`${WEB}/admin/posts/${postB.json.id}`);
    await page.waitFor(`document.querySelector('textarea')`, 8000);
    const bState = await page.eval(`
      ({
        banner: document.body.innerText.includes('检测到未保存的本地草稿'),
        body: document.querySelector('textarea').value,
        keys: Object.keys(localStorage).filter(k => k.startsWith('blog_draft_v1:'))
      })
    `);
    rec(
      '新建与不同文章草稿隔离',
      bState?.banner === false && bState?.body === 'bbb' && (bState?.keys || []).includes(`blog_draft_v1:post:${postA.json.id}`),
      JSON.stringify(bState),
    );

    await page.eval(`
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('登出'))?.click();
    `);
    await sleep(400);
    await page.eval(`
      const dialog = document.querySelector('[role="alertdialog"]');
      const btn = dialog ? [...dialog.querySelectorAll('button')].find(b => b.textContent.trim() === '登出') : null;
      btn?.click();
    `);
    await page.waitFor(`location.pathname.includes('/admin/login')`, 8000);
    const keysAfterLogout = await page.eval(`Object.keys(localStorage).filter(k => k.startsWith('blog_draft_v1:'))`);
    rec('登出清理 blog_draft_v1:*', Array.isArray(keysAfterLogout) && keysAfterLogout.length === 0, JSON.stringify(keysAfterLogout));

    await page.eval(`
      const boom = () => { throw new Error('blocked'); };
      Storage.prototype.getItem = boom;
      Storage.prototype.setItem = boom;
      Storage.prototype.removeItem = boom;
      Storage.prototype.clear = boom;
      Storage.prototype.key = boom;
    `);
    await page.goto(`${WEB}/admin/login`);
    await page.eval(`
      const inputs = [...document.querySelectorAll('input')];
      const user = inputs.find(i => i.type !== 'password') || inputs[0];
      const pass = inputs.find(i => i.type === 'password');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(user, 'admin');
      user.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(pass, 'ChangeMe_2026!');
      pass.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('button[type="submit"], button').click();
    `);
    await page.waitFor(`location.pathname.startsWith('/admin') && !location.pathname.includes('/login')`, 10000);
    await page.goto(`${WEB}/admin/posts/new`);
    await page.waitFor(`document.querySelector('textarea')`, 8000);
    await page.eval(`
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const title = document.querySelector('input[placeholder="标题"]');
      setter.call(title, '无存储也可保存');
      title.dispatchEvent(new Event('input', { bubbles: true }));
      const ta = document.querySelector('textarea');
      const tset = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      tset.call(ta, 'localStorage disabled body');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('button[type="submit"]').click();
    `);
    const savedWithoutStorage = await page.waitFor(`location.pathname.includes('/admin/posts/') && !location.pathname.endsWith('/new')`, 8000);
    rec('禁用 localStorage 时编辑保存正常', savedWithoutStorage, `saved=${savedWithoutStorage} url=${await page.eval('String(location.pathname)')}`);
  });

  // ---------- 6. archives + RSS ----------
  await login(jar);
  const oldPinned = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '置顶旧文',
      slug: `pinned-old-${Date.now()}`,
      contentMd: 'old pinned',
      status: 'published',
      isPinned: true,
    },
  });
  await sleep(1100);
  const newer = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '较新文章 <>&"\'',
      slug: `newer-rss-${Date.now()}`,
      summary: '摘要含 <tag> & "quote"',
      contentMd: 'newer body',
      status: 'published',
    },
  });
  const draftHidden = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '归档不可见草稿',
      slug: `archive-draft-${Date.now()}`,
      contentMd: 'draft',
      status: 'draft',
    },
  });
  mysql(`UPDATE posts SET published_at = '2020-01-02 03:04:05.000' WHERE id = ${oldPinned.json.id};`);
  await req(`/admin/posts/${oldPinned.json.id}`, {
    method: 'PUT',
    jar,
    body: {
      title: oldPinned.json.title,
      slug: oldPinned.json.slug,
      contentMd: 'old pinned',
      status: 'published',
      isPinned: true,
      version: oldPinned.json.version,
    },
  });

  const archives = await req('/posts/archives');
  const flat = (archives.json?.years || []).flatMap((y) => y.posts);
  const onlyPublished = flat.every((p) => p.slug !== draftHidden.json.slug);
  const oldIdx = flat.findIndex((p) => p.slug === oldPinned.json.slug);
  const newIdx = flat.findIndex((p) => p.slug === newer.json.slug);
  rec(
    '/archives 仅 published 且置顶旧文按真实 published_at 排序',
    archives.status === 200 && onlyPublished && newIdx >= 0 && oldIdx > newIdx,
    `status=${archives.status} onlyPublished=${onlyPublished} newIdx=${newIdx} oldIdx=${oldIdx} total=${archives.json?.total}`,
  );

  const archivesHtml = await fetch(`${WEB}/archives`).then((r) => r.text());
  rec('归档页展示总数且不含草稿', archivesHtml.includes('归档') && !archivesHtml.includes('归档不可见草稿'), `hasDraft=${archivesHtml.includes('归档不可见草稿')}`);

  await withChrome(async (page) => {
    await page.setViewport(375, 812);
    await page.goto(`${WEB}/archives`);
    await sleep(600);
    const overflow = await page.eval(`
      ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        innerWidth: window.innerWidth
      })
    `);
    rec(
      '375px 归档页无横向溢出',
      overflow && overflow.scrollWidth <= overflow.clientWidth + 1,
      JSON.stringify(overflow),
    );
  });

  const sitemap = await fetch(`${WEB}/sitemap.xml`).then((r) => r.text());
  rec('sitemap 含 /archives', sitemap.includes('/archives'), sitemap.includes('/archives') ? 'yes' : 'no');

  const rss = await fetch(`${WEB}/rss.xml`);
  const rssText = await rss.text();
  const itemCount = (rssText.match(/<item>/g) || []).length;
  let xmlOk = false;
  try {
    const tmpRss = join(tmpdir(), `blog-v11-rss-${Date.now()}.xml`);
    writeFileSync(tmpRss, rssText, 'utf8');
    const parsed = execSync(
      `powershell -NoProfile -Command "[xml](Get-Content -Raw -Encoding UTF8 '${tmpRss}') | Out-Null; Write-Output 'XML_OK'"`,
      { encoding: 'utf8' },
    );
    xmlOk =
      parsed.includes('XML_OK') &&
      rssText.includes('<rss') &&
      rssText.includes('<channel>') &&
      (rssText.includes('较新文章 <>&"\'') || rssText.includes('&lt;')) &&
      !rssText.includes('<description><tag>');
  } catch {
    xmlOk = false;
  }
  rec(
    '/rss.xml 200 且特殊字符可解析、条目 <=20',
    rss.status === 200 &&
      String(rss.headers.get('content-type') || '').includes('application/xml') &&
      itemCount <= 20 &&
      xmlOk,
    `status=${rss.status} type=${rss.headers.get('content-type')} items=${itemCount} xmlOk=${xmlOk}`,
  );

  const publishedSnapshot = mysql("SELECT id, status, version FROM posts;")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [id, status, version] = line.split('\t');
      return { id: Number(id), status, version: Number(version) };
    });
  const publishedRows = publishedSnapshot.filter((row) => row.status === 'published');
  try {
    for (const row of publishedRows) {
      await req(`/admin/posts/${row.id}/status`, {
        method: 'PATCH',
        jar,
        body: { status: 'archived' },
      });
    }
    await sleep(500);
    const emptyRss = await fetch(`${WEB}/rss.xml`);
    const emptyText = await emptyRss.text();
    rec(
      '0 篇时 RSS 仍 200 且为合法空 channel',
      emptyRss.status === 200 && emptyText.includes('<channel>') && !emptyText.includes('<item>'),
      `status=${emptyRss.status} items=${(emptyText.match(/<item>/g) || []).length}`,
    );
  } finally {
    for (const row of publishedSnapshot) {
      mysql(`UPDATE posts SET status='${row.status}', version=${row.version} WHERE id=${row.id};`);
    }
  }

  const homeHtml = await fetchTextRetry(`${WEB}/`);
  const detailHtml = await fetchTextRetry(`${WEB}/posts/${newer.json.slug}`);
  rec(
    '首页与详情 head 含 /rss.xml',
    homeHtml.includes('/rss.xml') && detailHtml.includes('/rss.xml'),
    `home=${homeHtml.includes('/rss.xml')} detail=${detailHtml.includes('/rss.xml')}`,
  );

  writeEnvValue('TRUSTED_PROXIES', '"127.0.0.1,::1"');
  writeEnvValue('FRONTEND_INTERNAL_URL', '"http://127.0.0.1:3000"');
  if (!(await waitHealth(3000))) await startBackend();
  clearLocks();

  // ---------- 7. fix-scope coverage ----------
  await login(jar);
  const page1 = await req('/admin/posts?page=1&pageSize=1', { jar });
  const page2 = await req('/admin/posts?page=2&pageSize=1', { jar });
  rec(
    '后台文章列表支持 page/pageSize 分页',
    page1.status === 200 &&
      page1.json?.pagination?.page === 1 &&
      page1.json?.pagination?.pageSize === 1 &&
      Array.isArray(page1.json?.items) &&
      page1.json.items.length <= 1 &&
      page2.status === 200 &&
      page2.json?.pagination?.page === 2,
    `p1=${page1.status}/${page1.json?.items?.length}/${JSON.stringify(page1.json?.pagination)} p2=${page2.status}/${JSON.stringify(page2.json?.pagination)}`,
  );

  const tagDup = await req('/admin/tags', {
    method: 'POST',
    jar,
    body: { name: `dup-tag-${Date.now()}`, slug: `dup-tag-${Date.now()}` },
  });
  const dupPost = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '重复 tagIds',
      slug: `dup-tags-${Date.now()}`,
      contentMd: 'dup tags body',
      status: 'draft',
      tagIds: [tagDup.json.id, tagDup.json.id],
    },
  });
  rec(
    '重复 tagIds 去重后可保存',
    (dupPost.status === 200 || dupPost.status === 201) &&
      Array.isArray(dupPost.json?.tagIds) &&
      dupPost.json.tagIds.length === 1 &&
      dupPost.json.tagIds[0] === tagDup.json.id,
    `status=${dupPost.status} tagIds=${JSON.stringify(dupPost.json?.tagIds)} body=${dupPost.text}`,
  );

  const xssAdmin = await req('/admin/posts?keyword=XSS', { jar });
  const xssItem = (xssAdmin.json?.items || []).find((p) => p.slug === 'xss-test');
  if (xssItem) {
    const xssDetail = await req(`/admin/posts/${xssItem.id}`, { jar });
    const resaved = await req(`/admin/posts/${xssItem.id}`, {
      method: 'PUT',
      jar,
      body: {
        title: xssDetail.json.title,
        slug: xssDetail.json.slug,
        summary: '',
        contentMd: xssDetail.json.contentMd,
        coverUrl: xssDetail.json.coverUrl,
        status: xssDetail.json.status,
        isPinned: xssDetail.json.isPinned,
        categoryId: xssDetail.json.categoryId,
        tagIds: xssDetail.json.tagIds,
        seoTitle: xssDetail.json.seoTitle,
        seoDescription: xssDetail.json.seoDescription,
        version: xssDetail.json.version,
      },
    });
    rec(
      'markdown-it 摘要不再残留表格碎片',
      (resaved.status === 200 || resaved.status === 201) &&
        !String(resaved.json?.summary || '').includes('| A | B |') &&
        !String(resaved.json?.summary || '').includes('|'),
      `status=${resaved.status} summary=${resaved.json?.summary}`,
    );
  } else {
    rec('markdown-it 摘要不再残留表格碎片', false, 'xss-test not found');
  }

  clearLocks();
  for (let i = 0; i < 5; i++) {
    await req('/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'wrong-password' },
    });
  }
  const sixthIp = await req('/auth/login', {
    method: 'POST',
    body: { username: 'other_user', password: 'wrong-password' },
  });
  const lockRows = mysql("SELECT rate_key, fail_count, locked_until FROM login_rate_limits;")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  rec(
    '仅锁 IP：同 IP 第 6 次 429 且无限 user: 键',
    sixthIp.status === 429 && lockRows.every((line) => line.startsWith('ip:')) && lockRows.some((line) => line.includes('ip:')),
    `sixth=${sixthIp.status} rows=${lockRows.join(' | ')}`,
  );
  clearLocks();

  for (let i = 0; i < 5; i++) {
    await req(`${WEB}/api/v1/auth/login`, {
      method: 'POST',
      body: { username: 'admin', password: 'wrong-password' },
    });
  }
  const rewriteSixth = await req(`${WEB}/api/v1/auth/login`, {
    method: 'POST',
    body: { username: 'admin', password: 'wrong-password' },
  });
  const rewriteKeys = mysql("SELECT rate_key FROM login_rate_limits;")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  rec(
    '经 :3000 rewrite 的客户端 IP 核对',
    rewriteSixth.status === 429 && rewriteKeys.length === 1 && /^ip:(127\.0\.0\.1|::1)$/.test(rewriteKeys[0]),
    `sixth=${rewriteSixth.status} keys=${rewriteKeys.join(',')}`,
  );
  const directAfterRewrite = await req('/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: 'ChangeMe_2026!' },
  });
  rec(
    'rewrite 锁定后直连同 IP 仍 429',
    directAfterRewrite.status === 429,
    `status=${directAfterRewrite.status}`,
  );
  clearLocks();

  let redirectSafe = false;
  let redirectEvidence = '';
  try {
    await withChrome(async (page) => {
      await page.goto(`${WEB}/admin/login?redirect=${encodeURIComponent('https://evil.example')}`);
      await page.eval(`
        const inputs = [...document.querySelectorAll('input')];
        const user = inputs.find(i => i.type !== 'password') || inputs[0];
        const pass = inputs.find(i => i.type === 'password');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(user, 'admin');
        user.dispatchEvent(new Event('input', { bubbles: true }));
        setter.call(pass, 'ChangeMe_2026!');
        pass.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('button[type="submit"], button').click();
      `);
      await page.waitFor(`location.pathname.startsWith('/admin') && !location.pathname.includes('login')`, 8000);
      const href = await page.eval('String(location.href)');
      redirectSafe = typeof href === 'string' && href.startsWith(`${WEB}/admin`) && !href.includes('evil.example');
      redirectEvidence = href;
    });
  } catch (err) {
    redirectSafe = false;
    redirectEvidence = String(err);
  }
  rec('Open Redirect 拦截非法 redirect', redirectSafe, redirectEvidence);

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    for (const f of failed) console.log(`FAILED: ${f.name} :: ${f.evidence}`);
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      writeEnvValue('TRUSTED_PROXIES', '"127.0.0.1,::1"');
      writeEnvValue('FRONTEND_INTERNAL_URL', '"http://127.0.0.1:3000"');
      if (!(await waitHealth(2000))) await startBackend();
      clearLocks();
    } catch (err) {
      console.error('cleanup failed', err);
    }
  });
