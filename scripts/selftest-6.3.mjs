const API = 'http://127.0.0.1:4000/api/v1';
const WEB = 'http://127.0.0.1:3000';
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
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(jar && Object.keys(jar).length ? { cookie: cookieHeader(jar) } : {}),
      ...(headers || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  if (jar) absorbCookies(jar, res);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { res, text, json, status: res.status };
}

async function main() {
  const jar = {};

  // 1. unauth admin API
  const unauth = await req('/admin/posts');
  rec('未登录直调 /admin/* 返 401', unauth.status === 401, `status=${unauth.status} body=${unauth.text}`);

  const adminPage = await fetch(`${WEB}/admin/posts`, { redirect: 'manual' });
  const loginLocation = adminPage.headers.get('location') || '';
  rec(
    '未登录访问 /admin/* 跳登录',
    (adminPage.status === 307 || adminPage.status === 302) &&
      loginLocation.includes('/admin/login') &&
      loginLocation.includes('redirect='),
    `status=${adminPage.status} location=${loginLocation}`,
  );

  const login = await req('/auth/login', {
    method: 'POST',
    jar,
    body: { username: 'admin', password: 'ChangeMe_2026!' },
  });
  rec('管理员登录成功', login.status === 201 || login.status === 200, `status=${login.status} cookie=${Boolean(jar.admin_token)}`);

  const oldCookie = { ...jar };
  const logout = await req('/auth/logout', { method: 'POST', jar });
  rec('登出成功', logout.status === 200 || logout.status === 201, `status=${logout.status} body=${logout.text}`);
  const replay = await req('/admin/posts', {
    method: 'POST',
    jar: oldCookie,
    body: { title: 'replay', contentMd: 'x' },
  });
  rec('登出后旧 Cookie 重放写接口 401', replay.status === 401, `status=${replay.status} body=${replay.text}`);

  const login2 = await req('/auth/login', {
    method: 'POST',
    jar,
    body: { username: 'admin', password: 'ChangeMe_2026!' },
  });
  if (!(login2.status === 200 || login2.status === 201)) {
    rec('重新登录', false, login2.text);
    throw new Error('cannot login');
  }

  const cat = await req('/admin/categories', {
    method: 'POST',
    jar,
    body: { name: '技术', slug: 'tech', description: '技术文章' },
  });
  const tag = await req('/admin/tags', {
    method: 'POST',
    jar,
    body: { name: 'NestJS', slug: 'nestjs' },
  });
  rec('创建分类标签', cat.status < 300 && tag.status < 300, `cat=${cat.status} tag=${tag.status}`);

  const emptyDraft = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '空草稿',
      slug: 'empty-draft',
      contentMd: '',
      status: 'draft',
      categoryId: cat.json.id,
      tagIds: [tag.json.id],
    },
  });
  rec('创建空正文草稿', emptyDraft.status === 201 || emptyDraft.status === 200, `status=${emptyDraft.status} id=${emptyDraft.json?.id}`);

  const list = await req('/posts');
  const search = await req('/posts/search?q=empty-draft');
  const detail = await req('/posts/empty-draft');
  const sitemap = await fetch(`${WEB}/sitemap.xml`).then((r) => r.text());
  rec(
    '空草稿前台列表/搜索/详情 404 且 sitemap 不可见',
    !list.json.items.some((p) => p.slug === 'empty-draft') &&
      search.json.items.length === 0 &&
      detail.status === 404 &&
      !sitemap.includes('empty-draft'),
    `listHas=${list.json.items.some((p) => p.slug === 'empty-draft')} search=${search.json.items.length} detail=${detail.status} sitemapHas=${sitemap.includes('empty-draft')}`,
  );

  const publishEmpty = await req(`/admin/posts/${emptyDraft.json.id}/status`, {
    method: 'PATCH',
    jar,
    body: { status: 'published' },
  });
  rec('空草稿直接发布 400', publishEmpty.status === 400, `status=${publishEmpty.status} body=${publishEmpty.text}`);

  const filled = await req(`/admin/posts/${emptyDraft.json.id}`, {
    method: 'PUT',
    jar,
    body: {
      title: '空草稿',
      slug: 'empty-draft',
      contentMd: '补全后的正文 hello published',
      status: 'published',
      categoryId: cat.json.id,
      tagIds: [tag.json.id],
      version: emptyDraft.json.version,
    },
  });
  rec('补正文后发布', filled.status < 300 && filled.json.status === 'published', `status=${filled.status} publishedAt=${filled.json?.publishedAt}`);
  const firstPublishedAt = filled.json.publishedAt;

  await new Promise((r) => setTimeout(r, 400));
  const homeHtml = await fetch(`${WEB}/`).then((r) => r.text());
  const catHtml = await fetch(`${WEB}/categories/tech`).then((r) => r.text());
  const tagHtml = await fetch(`${WEB}/tags/nestjs`).then((r) => r.text());
  const searchApi = await req('/posts/search?q=hello');
  const searchHtml = await fetch(`${WEB}/search?q=hello`).then((r) => r.text());
  const detailHtmlRes = await fetch(`${WEB}/posts/empty-draft`);
  const detailHtml = await detailHtmlRes.text();
  const sitemap2 = await fetch(`${WEB}/sitemap.xml`).then((r) => r.text());
  rec(
    '发布后立即命中首页/分类/标签/搜索/详情/sitemap',
    homeHtml.includes('空草稿') &&
      catHtml.includes('空草稿') &&
      tagHtml.includes('空草稿') &&
      searchApi.status === 200 &&
      searchApi.json.items.some((p) => p.slug === 'empty-draft') &&
      searchHtml.includes('空草稿') &&
      detailHtmlRes.status === 200 &&
      detailHtml.includes('补全后的正文') &&
      sitemap2.includes('empty-draft'),
    `home=${homeHtml.includes('空草稿')} cat=${catHtml.includes('空草稿')} tag=${tagHtml.includes('空草稿')} searchApi=${searchApi.status}/${searchApi.json?.items?.length} searchPage=${searchHtml.includes('空草稿')} detail=${detailHtmlRes.status} sitemap=${sitemap2.includes('empty-draft')}`,
  );

  const archived = await req(`/admin/posts/${emptyDraft.json.id}/status`, {
    method: 'PATCH',
    jar,
    body: { status: 'archived' },
  });
  const afterArchive = await req('/posts/empty-draft');
  rec('下线 archived 立即 404', archived.status < 300 && afterArchive.status === 404, `archive=${archived.status} detail=${afterArchive.status}`);

  const republish = await req(`/admin/posts/${emptyDraft.json.id}/status`, {
    method: 'PATCH',
    jar,
    body: { status: 'published' },
  });
  rec(
    '重新发布 publishedAt 与首次一致',
    republish.json?.publishedAt === firstPublishedAt,
    `first=${firstPublishedAt} again=${republish.json?.publishedAt}`,
  );

  const neighbor = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: '相邻文章',
      slug: 'neighbor-post',
      contentMd: 'neighbor body',
      status: 'published',
      categoryId: cat.json.id,
    },
  });
  const beforeDelete = await req('/posts/neighbor-post');
  const del = await req(`/admin/posts/${emptyDraft.json.id}`, { method: 'DELETE', jar });
  const afterDelete = await req('/posts/empty-draft');
  const neighborAfter = await req('/posts/neighbor-post');
  rec(
    '物理删除后详情 404 且相邻文章跳过已删项',
    del.json?.ok === true &&
      afterDelete.status === 404 &&
      neighborAfter.status === 200 &&
      neighborAfter.json.prevPost?.slug !== 'empty-draft' &&
      neighborAfter.json.nextPost?.slug !== 'empty-draft',
    `del=${del.status} deletedDetail=${afterDelete.status} neighborPrev=${neighborAfter.json?.prevPost?.slug} neighborNext=${neighborAfter.json?.nextPost?.slug} beforePrev=${beforeDelete.json?.prevPost?.slug}`,
  );

  // optimistic lock
  const lockPost = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: { title: '锁测试', slug: 'lock-test', contentMd: 'v1', status: 'draft' },
  });
  const v = lockPost.json.version;
  const put1 = await req(`/admin/posts/${lockPost.json.id}`, {
    method: 'PUT',
    jar,
    body: { title: '锁测试', slug: 'lock-test', contentMd: 'winner', status: 'draft', version: v },
  });
  const put2 = await req(`/admin/posts/${lockPost.json.id}`, {
    method: 'PUT',
    jar,
    body: { title: '锁测试', slug: 'lock-test', contentMd: 'loser', status: 'draft', version: v },
  });
  const afterLock = await req(`/admin/posts/${lockPost.json.id}`, { jar });
  rec(
    '乐观锁后者 409 且库内为前者内容',
    put1.status < 300 && put2.status === 409 && put2.json.code === 'VERSION_CONFLICT' && afterLock.json.contentMd === 'winner',
    `put1=${put1.status} put2=${put2.status} code=${put2.json?.code} content=${afterLock.json?.contentMd}`,
  );

  const dup = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: { title: '重复', slug: 'lock-test', contentMd: 'x', status: 'draft' },
  });
  rec('重复 Slug 409 SLUG_CONFLICT', dup.status === 409 && dup.json.code === 'SLUG_CONFLICT', `status=${dup.status} body=${dup.text}`);

  const catDel = await req(`/admin/categories/${cat.json.id}`, { method: 'DELETE', jar });
  rec(
    '删除仍挂文章的分类 409 CATEGORY_NOT_EMPTY',
    catDel.status === 409 && catDel.json.code === 'CATEGORY_NOT_EMPTY' && catDel.json.details?.postCount >= 1,
    `status=${catDel.status} body=${catDel.text}`,
  );

  const tagged = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: { title: '带标签', slug: 'tagged-post', contentMd: 'tagged', status: 'draft', tagIds: [tag.json.id] },
  });
  const tagDel = await req(`/admin/tags/${tag.json.id}`, { method: 'DELETE', jar });
  const taggedAfter = await req(`/admin/posts/${tagged.json.id}`, { jar });
  rec(
    '删除已关联标签后文章完好且关联移除',
    tagDel.json?.ok === true && taggedAfter.status === 200 && taggedAfter.json.tagIds.length === 0,
    `tagDel=${tagDel.status} post=${taggedAfter.status} tagIds=${JSON.stringify(taggedAfter.json?.tagIds)}`,
  );

  const xssMd = `## 重复标题

### 重复标题

| A | B |
| --- | --- |
| 1 | 2 |

\`\`\`js
console.log(1)
\`\`\`

<script>alert(1)</script>

<img src=x onerror=alert(1)>

[恶意链接](javascript:alert(1))
`;
  const xssPost = await req('/admin/posts', {
    method: 'POST',
    jar,
    body: {
      title: 'XSS 测试文',
      slug: 'xss-test',
      contentMd: xssMd,
      status: 'published',
      seoTitle: 'XSS SEO Title',
      seoDescription: 'XSS SEO Description',
    },
  });
  rec('发布 XSS 测试文', xssPost.status < 300, `status=${xssPost.status}`);
  await new Promise((r) => setTimeout(r, 400));
  const xssHtml = await fetch(`${WEB}/posts/xss-test`).then((r) => r.text());
  const hasScript = /<script[\s>]/i.test(xssHtml) && xssHtml.includes('alert(1)');
  const hasJsHref = /href=["']javascript:/i.test(xssHtml);
  const hasOnError = /onerror=/i.test(xssHtml);
  rec(
    'Markdown XSS：脚本与 javascript: 被拦截',
    !hasScript && !hasJsHref && !hasOnError && xssHtml.includes('XSS 测试文'),
    `script=${hasScript} jsHref=${hasJsHref} onerror=${hasOnError} hasTitle=${xssHtml.includes('XSS 测试文')} toc=${xssHtml.includes('目录')} copy=${xssHtml.includes('复制')}`,
  );
  rec('TOC 与一键复制标记存在', xssHtml.includes('目录') && xssHtml.includes('复制'), `toc=${xssHtml.includes('目录')} copy=${xssHtml.includes('复制')}`);

  rec(
    'SEO HTML 直出 title/description/canonical/正文',
    xssHtml.includes('XSS SEO Title') &&
      xssHtml.includes('XSS SEO Description') &&
      xssHtml.includes('rel="canonical"') &&
      xssHtml.includes('console') &&
      xssHtml.includes('hljs'),
    `title=${xssHtml.includes('XSS SEO Title')} desc=${xssHtml.includes('XSS SEO Description')} canonical=${xssHtml.includes('canonical')} body=${xssHtml.includes('console')}`,
  );

  const robots = await fetch(`${WEB}/robots.txt`).then((r) => r.text());
  rec('robots.txt 含 Disallow: /admin', /Disallow:\s*\/admin/i.test(robots), robots.replace(/\s+/g, ' '));

  const views = [];
  const viewJar = {};
  for (let i = 0; i < 5; i++) {
    views.push(await req('/posts/xss-test/views', { method: 'POST', jar: viewJar, headers: { 'user-agent': 'selftest-ua' } }));
  }
  const counted = views.filter((v) => v.json?.counted).length;
  rec(
    '同一会话连续 5 次 /views 仅 +1',
    counted === 1 && views[4].json.viewCount === views[0].json.viewCount,
    `countedFlags=${views.map((v) => v.json?.counted).join(',')} viewCounts=${views.map((v) => v.json?.viewCount).join(',')}`,
  );

  const pct = await req('/posts/search?q=%25');
  const space = await req('/posts/search?q=%20%20');
  const longQ = await req(`/posts/search?q=${'a'.repeat(101)}`);
  const page0 = await req('/posts?page=0');
  const pageAbc = await req('/posts?page=abc');
  const page999 = await req('/posts?page=999');
  rec(
    '搜索 % 按字面匹配且不报错',
    pct.status === 200 && pct.json.pagination.total === 0,
    `status=${pct.status} total=${pct.json?.pagination?.total}`,
  );
  const hello = await req('/posts/search?q=XSS');
  rec('搜索已发布文章可命中', hello.status === 200 && hello.json.items.some((p) => p.slug === 'xss-test'), `status=${hello.status} total=${hello.json?.pagination?.total}`);
  rec('搜索空格视为空关键词返回空列表', space.status === 200 && space.json.items.length === 0, `status=${space.status} total=${space.json?.pagination?.total}`);
  rec('搜索超过 100 字 400', longQ.status === 400, `status=${longQ.status} body=${longQ.text}`);
  rec('page=0 回退第 1 页', page0.status === 200 && page0.json.pagination.page === 1, `page=${page0.json?.pagination?.page}`);
  rec('page=abc 回退第 1 页', pageAbc.status === 200 && pageAbc.json.pagination.page === 1, `page=${pageAbc.json?.pagination?.page}`);
  rec(
    'page=999 返回空 items 与真实 total',
    page999.status === 200 && page999.json.items.length === 0 && page999.json.pagination.total >= 1,
    `items=${page999.json?.items?.length} total=${page999.json?.pagination?.total} page=${page999.json?.pagination?.page}`,
  );

  const failJar = {};
  let lastFail;
  for (let i = 1; i <= 5; i++) {
    lastFail = await req('/auth/login', {
      method: 'POST',
      jar: failJar,
      body: { username: 'admin', password: 'wrong-password' },
    });
  }
  rec('连续输错第 5 次仍 401', lastFail.status === 401, `status=${lastFail.status} body=${lastFail.text}`);
  const sixth = await req('/auth/login', {
    method: 'POST',
    jar: failJar,
    body: { username: 'admin', password: 'wrong-password' },
  });
  rec(
    '第 6 次立即 429',
    sixth.status === 429 && sixth.json?.code === 'TOO_MANY_REQUESTS',
    `status=${sixth.status} retry=${sixth.res.headers.get('retry-after')} body=${sixth.text}`,
  );

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
