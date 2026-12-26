# 个人博客三期 v1.2 交付报告

基线范围：1A 单机 Docker Compose + 反向代理 HTTPS 标准部署包 / 2A 前台对齐后台极简纸墨风 / 3A 每日自动备份 MySQL + uploads，保留 14 天，并完成空白库恢复演练 / 4A 不做评论 / 5A 统计暂缓，纳入 V12-06 全站一键导出 / 6A 不做回收站与定时发布。

代码目录：`C:\Users\Administrator\orca\projects\personal-blog`。未改 Aegis 或其他目录，未开 PR，未推远程。

## 1. 实际变更/新增文件

### 基线与忽略规则
- `.gitignore`

### 后端
- `backend/package.json`
- `backend/package-lock.json`
- `backend/src/app.module.ts`
- `backend/src/main.ts`
- `backend/src/settings/settings.service.ts`
- `backend/src/common/utils/production-env.util.ts`
- `backend/src/export/export.module.ts`
- `backend/src/export/export.controller.ts`
- `backend/src/export/export.service.ts`
- `backend/Dockerfile`
- `backend/.dockerignore`

### 前端
- `frontend/next.config.mjs`
- `frontend/Dockerfile`
- `frontend/.dockerignore`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/app/not-found.tsx`
- `frontend/src/app/robots.ts`
- `frontend/src/app/sitemap.ts`
- `frontend/src/app/rss.xml/route.ts`
- `frontend/src/app/(public)/layout.tsx`
- `frontend/src/app/(public)/page.tsx`
- `frontend/src/app/(public)/about/page.tsx`
- `frontend/src/app/(public)/archives/page.tsx`
- `frontend/src/app/(public)/search/page.tsx`
- `frontend/src/app/(public)/posts/[slug]/page.tsx`
- `frontend/src/app/(public)/categories/[slug]/page.tsx`
- `frontend/src/app/(public)/tags/[slug]/page.tsx`
- `frontend/src/app/admin/(protected)/settings/page.tsx`
- `frontend/src/components/public/SiteHeader.tsx`
- `frontend/src/components/public/SiteFooter.tsx`
- `frontend/src/components/public/PostCard.tsx`
- `frontend/src/components/public/SafeImage.tsx`
- `frontend/src/components/public/MarkdownBody.tsx`
- `frontend/src/components/public/TableOfContents.tsx`
- `frontend/src/lib/seo.ts`
- `frontend/src/lib/site-url.ts`

### 部署与备份
- `docker-compose.prod.yml`
- `docker-compose.prod.drill.yml`
- `.env.production.example`
- `deploy/Caddyfile`
- `deploy/Caddyfile.drill`
- `deploy/RUNBOOK.md`
- `deploy/scripts/backup.sh`
- `deploy/scripts/restore.sh`
- `deploy/scripts/drill-backup-restore.mjs`

### 自测与报告
- `scripts/selftest-v1.1.mjs`
- `scripts/selftest-v1.2.mjs`
- `scripts/DELIVERY-REPORT-v1.2.md`

未提交：`.env`、`.env.local`、`.env.production`、`.env.production.localdrill`、上传图片、日志、备份、`node_modules`。

## 2. Git commit

- 基线：`5fc7540` `chore: initialize personal-blog git baseline on main`
- 本期交付：`25cd4bc70d785e19731cec1efabca0262f970c69` `feat: deliver personal blog v1.2 export, paper-ink frontend, deploy pack, and backup drill`
- 导出契约修正：按定稿改为 `README-EXPORT.md`、`site-settings.json`、`taxonomies.json` 与 `posts/<status>/<filename>.md`，并同步自测与本报告。
- 导出字段与文件名再修正：`site-settings.json` 补上 `updatedAt`；文件名按 `replace(/[^a-zA-Z0-9._-\u4e00-\u9fa5]/g, '-')` 清洗并去掉首尾 `.` 与 `-`。
- 提交前已核验暂存区不含密钥、上传图、日志、备份和 `node_modules`。

## 3. Step 1 基线核验

当前目录原先不是 Git 仓库。已写入严格 `.gitignore`，清理 `backend/logs/`，执行 `git init` 并切到 `main`，建立干净基线 `5fc7540`。

Docker MySQL 实库复跑：
- 首次直接复跑时，库内仍有上次自测残留分类/标签/文章。清理 `posts` / `categories` / `tags` 后复跑。
- `node scripts/selftest-6.3.mjs`：基线核验 **33/33**；本期收口再跑仍为 **33/33**。
- `node scripts/selftest-v1.1.mjs`：基线核验时曾在 `directAfterRewrite` 遇到 `ECONNRESET`。已给 `req()` 增加重试并发送 `connection: close`，随后基线 **41/41**；本期收口再跑仍为 **41/41**。

登录防爆破保持仅按来源 IP 锁定 15 分钟。v1.1 自测覆盖：同 IP 5 次失败第 6 次 429、不同可信转发 IP 互不影响、直连伪造 `X-Forwarded-For` 无法绕过 IP 锁。

## 4. 功能落地摘要

### V12-06 全站一键导出
- 依赖：`archiver@^7.0.1`、`yaml@^2.9.1`、`@types/archiver@^8.0.0`。
- `GET /api/v1/admin/export`，`AdminAuthGuard`，未登录 401。
- 导出 draft/published/archived 文章、分类、标签、站点设置。不读取 users、password_hash、revoked_tokens、login_rate_limits、post_view_dedups 和环境变量密钥。
- 压缩包包含 `README-EXPORT.md`、`site-settings.json`、`taxonomies.json`，以及 `posts/<status>/<filename>.md`。文章 Frontmatter 仍用 yaml 生成。
- `site-settings.json` 只含 `siteTitle`、`siteSubtitle`、`siteUrl`、`defaultSeoDescription`、`aboutContentMd`、`footerText`、`socialLinks`、`updatedAt`。`taxonomies.json` 为 `{ categories, tags }`。`README-EXPORT.md` 记录导出时间、站点名、文章总数及草稿/已发布/已归档篇数。
- 文件名基名优先用 `post.slug`，再执行 `replace(/[^a-zA-Z0-9._-\u4e00-\u9fa5]/g, '-')`，并去掉首尾的 `.` 和 `-`；大小写不敏感防重名，冲突追加文章 id。
- 0 篇文章时仍输出合法 zip：实测含 `README-EXPORT.md`、`site-settings.json`、`taxonomies.json`，不含旧的 `categories.yaml`、`tags.yaml`、`settings.yaml`、`manifest.yaml`。
- 后台设置页已增加“全站内容导出 / 下载导出包”。浏览器点击后下载 `blog-export-2026-12-26.zip`。

### V12-04 前台纸墨风、TOC、OG/Twitter
- 公开页、页头、页脚、文章卡片、空状态、404 改用语义色，复用现有 `globals.css` 与 `components/ui`。
- 正文阅读宽度 `68ch`。浅色 `--muted-foreground: 215 18% 32%`，深色 `215 16% 74%`。
- 新增 `TableOfContents`：桌面 `IntersectionObserver` 滚动高亮，移动端折叠目录。锚点继续使用 `user-content-` 标题 id。
- `buildPageMetadata` 输出 canonical、RSS、OG、Twitter。无封面且无默认图时不输出空 `og:image`，twitter card 降级为 `summary`。
- `robots.ts`、sitemap、rss 优先读公开设置 `siteUrl`。

浏览器实地点击核验：
- 首页、归档、关于、搜索、文章页、404 均可打开。
- 文章页桌面目录可见，点击目录后 URL 变为 `#user-content-重复标题`。
- 390px 移动端目录默认折叠，展开后出现目录链接。
- 后台登录后设置页可见导出卡片，下载成功。

### V12-02 生产门禁与部署包
- 生产启动 6 项硬拦截已实现。容器启动命令先执行 `assertProductionEnv()`，再 `prisma migrate deploy`。
- 生产环境更新不安全 `siteUrl` 返回 400；启动时若库内 `site_url` 含 localhost / 127.0.0.1 或非 https，纠正为 `DEFAULT_SITE_URL`。
- `frontend/next.config.mjs` 开启 `output: 'standalone'`。公开页改为 `force-dynamic`，避免镜像构建阶段因 `backend` 主机不可达而预渲染失败。
- 生产 compose 网段 `172.28.0.0/24`；仅 Caddy 映射 80/443/443udp；mysql/backend/frontend 不映射宿主机端口。

本机生产演练（项目名 `blogv12prod`，叠加 `docker-compose.prod.drill.yml` 与 `deploy/Caddyfile.drill`）：
- `blogv12prod-backend`、`blogv12prod-frontend` 镜像构建成功。
- 四容器 healthy。Caddy `GET /api/v1/health` 200，首页 200 且含 `og:title`。
- 弱 JWT 容器退出码 1，日志：`JWT_SECRET and REVALIDATE_SECRET must not contain weak placeholder markers in production`。
- `COOKIE_SECURE=false` 容器退出码 1，日志：`COOKIE_SECURE must be true in production`。
- 回滚演练：停 backend/frontend/caddy，把 `:prev` 镜像重新标记后拉起，health 200，首页 200。
- 演练结束后已 `compose down`，并删除演练卷。本地开发端口仍为 MySQL 3306、backend 4000、frontend 3000。

本机没有真实公网域名，**没有签发公网证书**。公网 HTTPS 仍待真实域名解析到服务器后由 Caddy 申请。

### V12-03 备份恢复
- `deploy/scripts/backup.sh`、`restore.sh`、`drill-backup-restore.mjs` 已提供。
- Windows 上通过 Git Bash `C:\Program Files\Git\bin\bash.exe` 真实执行，未伪造结果。
- 演练证据见本地 `backups/drill-evidence.txt`（该目录不入库）。

空白库恢复演练结果：`DRILL_OK`。
- 备份批次 `20261226-202652`，随后轮转批次 `20261226-202715`。
- `sha256sum -c`：db 与 uploads 均为 OK。
- 空白库 `blog_restore_drill` 恢复后 posts/categories/tags/settings 与源库一致。
- 上传文件 21 个，sha256 全部匹配。
- 恢复库管理员登录 status=201。
- 超过 14 天的伪造旧备份被清理。
- 临时库 `blog_restore_drill` 已删除。

## 5. 三套自测结果

导出字段与文件名修正后收口复跑（真实执行）：
- `node scripts/selftest-6.3.mjs`：**33/33**，失败项：无
- `node scripts/selftest-v1.1.mjs`：**41/41**，失败项：无
- `node scripts/selftest-v1.2.mjs`：**20/20**，失败项：无

v1.2 覆盖：未登录导出 401、登录导出 zip、`README-EXPORT.md` / `site-settings.json` / `taxonomies.json`、不含旧 yaml/manifest 文件名、`site-settings.json` 含 `updatedAt` 的定稿字段、`taxonomies.json` 结构、README 计数、`posts/<status>/<slug>.md` 与 yaml Frontmatter、带空格或非法字符的文件名清洗、零敏感词、生产弱 JWT 拒绝启动、`COOKIE_SECURE=false` 拒绝启动、首页 OG/Twitter/canonical、robots 与 sitemap 对齐、TOC `user-content-` 锚点、无空 `og:image` 且 twitter 可降级为 summary、公开页不残留 `127.0.0.1:4000` / `backend:4000`、公开页无硬编码 slate 主色、0 篇文章仍输出合法 zip。

自测前已快照开发库到本地 `backups/dev-snapshot-before-v12-export-fields.sql`（不入库）。

## 6. 自测后库内状态

开发库与生产空库分开处理。自测后已清理测试残留：
- `users`：1（管理员）
- `posts`：0
- `categories`：0
- `tags`：0
- `site_settings`：标题“我的技术博客”，`site_url=http://localhost:3000`
- `login_rate_limits`：0
- `post_view_dedups`：0
- `backend/uploads/`：仅保留 `.gitkeep`。清理前已确认正文和封面都不再引用这些上传图。

本地仍可用空站点预览。如需恢复自测前数据，可用上述本地快照，不要把快照提交进 Git。

当前本机：MySQL 容器 `blog_mvp_mysql` healthy，backend `:4000` health ok，frontend `:3000` HTTP 200。

## 7. 生产部署包路径

- `deploy/RUNBOOK.md`
- `docker-compose.prod.yml`
- `docker-compose.prod.drill.yml`
- `deploy/Caddyfile`
- `.env.production.example`

## 8. 仍存在的风险和遗留项

- 公网 HTTPS 与真实证书仍待真实域名。本地只用 HTTP 反向代理验证了健康检查、弱密钥拒绝启动和回滚。
- 本地演练使用了临时强密钥，未写入本报告。上线前必须替换 `.env.production.example` 中的全部占位值。
- 生产 compose 的 MySQL 与开发容器 `blog_mvp_mysql` 不是同一套数据。上线前需单独初始化生产库，并确认 0 测试文章、0 测试分类/标签、0 测试上传图。
- `next start` 对 `output: 'standalone'` 会给出警告。本地预览目前仍用 `next start --port 3000`，页面与接口可用。Docker 生产镜像使用 `node server.js`。
- 后台概览页仍残留一处 `text-slate-500`。本期范围是前台公开页对齐纸墨风，未改后台业务页。
- 每日自动备份需要在目标机器上配置系统定时任务调用 `deploy/scripts/backup.sh`。本期交付了脚本和 14 天轮转实测，没有在 Windows 上安装系统计划任务。
- 备份脚本默认连接本地开发容器 `blog_mvp_mysql`。生产环境需按实际容器名或数据库地址传入 `MYSQL_CONTAINER` / `MYSQL_HOST`。
- 本期未做评论、统计、回收站、定时发布、在线 ZIP 导入、重型媒体库。

## 最终提交

- `25cd4bc70d785e19731cec1efabca0262f970c69` `feat: deliver personal blog v1.2 export, paper-ink frontend, deploy pack, and backup drill`
- 导出契约及字段、文件名修正后另做本地提交，最终 hash 以 `git log -1` 为准。
