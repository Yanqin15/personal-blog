# 个人博客 MVP 交付报告

## 实际变更/新增文件

- `.gitignore`
- `docker-compose.yml`
- `README.md`
- `backend/.env.example`
- `backend/nest-cli.json`
- `backend/package.json`
- `backend/package-lock.json`
- `backend/tsconfig.json`
- `backend/tsconfig.build.json`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/migration_lock.toml`
- `backend/prisma/migrations/20251223140000_init/migration.sql`
- `backend/src/main.ts`
- `backend/src/app.module.ts`
- `backend/src/health.controller.ts`
- `backend/src/sitemap.controller.ts`
- `backend/src/prisma/prisma.module.ts`
- `backend/src/prisma/prisma.service.ts`
- `backend/src/common/errors.ts`
- `backend/src/common/filters/http-exception.filter.ts`
- `backend/src/common/interceptors/logging.interceptor.ts`
- `backend/src/common/validators/is-safe-url.validator.ts`
- `backend/src/common/utils/client-ip.util.ts`
- `backend/src/common/utils/markdown-text.util.ts`
- `backend/src/common/utils/pagination.util.ts`
- `backend/src/common/utils/revalidate.util.ts`
- `backend/src/common/utils/slug.util.ts`
- `backend/src/auth/auth.module.ts`
- `backend/src/auth/auth.controller.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/admin-auth.guard.ts`
- `backend/src/auth/login-rate-limiter.ts`
- `backend/src/auth/dto.ts`
- `backend/src/cli/reset-password.ts`
- `backend/src/posts/posts.module.ts`
- `backend/src/posts/posts.service.ts`
- `backend/src/posts/public-posts.controller.ts`
- `backend/src/posts/admin-posts.controller.ts`
- `backend/src/posts/view-dedup.service.ts`
- `backend/src/categories/categories.module.ts`
- `backend/src/categories/categories.controller.ts`
- `backend/src/categories/categories.service.ts`
- `backend/src/tags/tags.module.ts`
- `backend/src/tags/tags.controller.ts`
- `backend/src/tags/tags.service.ts`
- `backend/src/settings/settings.module.ts`
- `backend/src/settings/settings.controller.ts`
- `backend/src/settings/settings.service.ts`
- `frontend/.env.example`
- `frontend/next-env.d.ts`
- `frontend/next.config.mjs`
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/postcss.config.mjs`
- `frontend/tailwind.config.ts`
- `frontend/tsconfig.json`
- `frontend/src/middleware.ts`
- `frontend/src/app/globals.css`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/not-found.tsx`
- `frontend/src/app/error.tsx`
- `frontend/src/app/robots.ts`
- `frontend/src/app/sitemap.ts`
- `frontend/src/app/api/revalidate/route.ts`
- `frontend/src/app/(public)/layout.tsx`
- `frontend/src/app/(public)/page.tsx`
- `frontend/src/app/(public)/about/page.tsx`
- `frontend/src/app/(public)/search/page.tsx`
- `frontend/src/app/(public)/posts/[slug]/page.tsx`
- `frontend/src/app/(public)/categories/[slug]/page.tsx`
- `frontend/src/app/(public)/tags/[slug]/page.tsx`
- `frontend/src/app/admin/login/layout.tsx`
- `frontend/src/app/admin/login/page.tsx`
- `frontend/src/app/admin/(protected)/layout.tsx`
- `frontend/src/app/admin/(protected)/page.tsx`
- `frontend/src/app/admin/(protected)/posts/page.tsx`
- `frontend/src/app/admin/(protected)/posts/new/page.tsx`
- `frontend/src/app/admin/(protected)/posts/[id]/page.tsx`
- `frontend/src/app/admin/(protected)/categories/page.tsx`
- `frontend/src/app/admin/(protected)/tags/page.tsx`
- `frontend/src/app/admin/(protected)/settings/page.tsx`
- `frontend/src/components/admin/PostEditor.tsx`
- `frontend/src/components/public/ThemeProvider.tsx`
- `frontend/src/components/public/ThemeToggle.tsx`
- `frontend/src/components/public/SafeImage.tsx`
- `frontend/src/components/public/MarkdownBody.tsx`
- `frontend/src/components/public/ViewCounter.tsx`
- `frontend/src/components/public/SiteHeader.tsx`
- `frontend/src/components/public/SiteFooter.tsx`
- `frontend/src/components/public/PostCard.tsx`
- `frontend/src/components/public/Pagination.tsx`
- `frontend/src/lib/types.ts`
- `frontend/src/lib/api-server.ts`
- `frontend/src/lib/api-client.ts`
- `frontend/src/lib/markdown.ts`
- `scripts/selftest-6.3.mjs`
- `scripts/resave-xss-post.mjs`
- `scripts/check-home-summary.mjs`
- `scripts/check-toc-anchors.mjs`
- `scripts/DELIVERY-REPORT.md`

本地未提交：`backend/.env`、`frontend/.env.local`（含本地随机 JWT/REVALIDATE 密钥）

## 启动命令

```sh
docker compose up -d mysql
cd backend && npm install && npx prisma migrate deploy && npm run build && npm run start:prod
cd frontend && npm install && npm run build && npm run start
```

开发态：backend `npm run start:dev`，frontend `npm run dev`。

忘密：`cd backend && npm run admin:reset-password -- --username admin --password "NewStrongPassword_123!"`

本地自测账号：`admin` / `ChangeMe_2026!`

当前本机已启动：MySQL 容器 `blog_mvp_mysql`（healthy）、backend `:4000` health ok、frontend `:3000` HTTP 200。

## 6.3 自测结果

收口后重新执行 `node scripts/selftest-6.3.mjs`：**33/33 通过，失败项：无**。

1. 鉴权与登出重放 / 登录防爆破
   - 通过。未登录 `GET /api/v1/admin/posts` → 401 UNAUTHORIZED。
   - 通过。未登录访问 `/admin/posts` → 307 `/admin/login?redirect=%2Fadmin%2Fposts`。
   - 通过。登出后用旧 Cookie `POST /api/v1/admin/posts` → 401。
   - 通过。连续错密第 5 次 401，第 6 次 429 TOO_MANY_REQUESTS，`Retry-After: 900`。

2. 空草稿 / 发布即时可见 / archived / publishedAt / 物理删除
   - 通过。空草稿不出现在列表、搜索、详情 404、sitemap 不含 `empty-draft`。
   - 通过。空草稿 PATCH 发布 → 400「空草稿不能发布，请先补全标题、slug 与正文」。
   - 通过。补正文发布后立即命中首页、分类、标签、搜索 API/页面、详情、sitemap.xml。
   - 通过。archived 后详情立即 404。
   - 通过。重新发布 `publishedAt` 仍为 `2026-12-23T14:05:23.981Z`。
   - 通过。物理删除后详情 404；相邻文章 prev/next 不再指向已删 slug。

3. 乐观锁 / Slug / 分类删除保护 / 标签删除
   - 通过。相同 version 先后 PUT：前者 200，后者 409 VERSION_CONFLICT，库内 `contentMd=winner`。
   - 通过。重复 slug → 409 SLUG_CONFLICT。
   - 通过。删除仍挂文章的分类 → 409 CATEGORY_NOT_EMPTY，`details.postCount=1`。
   - 通过。删除已关联标签后文章仍在，`tagIds=[]`。

4. Markdown XSS / TOC / 复制 / 375px
   - 通过。详情 HTML 无 `<script>`、无 `javascript:` href、无 `onerror`。
   - 通过。TOC 与复制按钮存在。
   - 通过。上一轮浏览器实测：375px 详情页与首页无横向溢出；复制按钮变为「已复制」。

5. 阅读量去重 / 搜索分页契约 / SEO / robots
   - 通过。同一会话连续 5 次 `/views`：`counted=true,false,false,false,false`，`viewCount` 保持 1。
   - 通过。搜索 `%` 返回 200 且 total=0；空格返回空列表；101 字 → 400；`page=0`/`page=abc` 回退 page=1；`page=999` 返回空 items 且 total=2。
   - 通过。详情原始 HTML 含 SEO title/description、canonical、正文代码。
   - 通过。`/robots.txt` 含 `Disallow: /admin`。

## 收口补测

- 重新保存 XSS 测试文后，摘要为：`重复标题 重复标题 | A | B | | | | | 1 | 2 | 恶意链接)`。
- 浏览器打开首页，XSS 测试文摘要不再出现 `script`、`onerror`、`javascript`。
- `node scripts/check-home-summary.mjs`：`hasScript=false`，`hasOnerror=false`，`hasJavascript=false`。
- 未登录访问 `/admin/posts` 的 Location 已改为 `/admin/login?redirect=%2Fadmin%2Fposts`。

## TOC 锚点对齐

- 原因：`frontend/src/lib/markdown.ts` 原先在 `rehype-sanitize` 之前提取 TOC，sanitize 默认 `clobberPrefix` 会把标题 id 改成 `user-content-*`，目录 `href` 仍是未加前缀的 slug。
- 修复：在 `rehypeSlug` 与 `rehypeSanitize` 之后再提取 TOC，目录 `href` 使用最终 HTML 中的 h2/h3 id。
- `curl` 检查 `http://127.0.0.1:3000/posts/xss-test`（HTTP 200）：
  - 正文标题：`<h2 id="user-content-重复标题">`、`<h3 id="user-content-重复标题-1">`
  - 目录链接：`href="#user-content-重复标题"`、`href="#user-content-重复标题-1"`
  - 每个目录目标都存在于对应标题 id 中。
- `node scripts/check-toc-anchors.mjs`：`aligned=true`，`missing=[]`；`hasCopy=true`，`hasCanonical=true`，`hasSeoTitle=true`；`hasScriptInProse=false`，`hasJsHref=false`，`hasOnerror=false`。
- XSS 清洗、代码复制按钮和 SEO 直出仍在。

## 遗留风险

- 登录吊销表、防爆破计数、阅读量去重均为进程内存；重启后旧 JWT 在 token_version 未变时仍有效，阅读量最多可能多重计 1 次。
- 登录防爆破按 IP + 用户名计数；本机反代后客户端 IP 可能都是 127.0.0.1。收口自测结束后该 IP 处于 15 分钟登录锁定，属防爆破预期行为。
- revalidate 失败只 warn，依赖 60s ISR 兜底。
- 本机 npm 默认走 `127.0.0.1:7890` 代理；代理未开时需临时绕过才能安装依赖。
- 未做生产部署；`.env` 中的本地密钥不要用于生产。
