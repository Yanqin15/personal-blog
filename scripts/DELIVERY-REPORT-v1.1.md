# 个人博客二期 v1.1 交付报告

基线：1A 不做评论 / 2A 本地持久化目录上传图片 / 3A 不做回收站 / 4A 不做草稿定时发布 / 5A RSS 仅输出摘要。评审通过，主人已拍板。

## 实际变更/新增文件

### 后端
- `backend/.env.example`
- `backend/.env`（本地同步 `TRUSTED_PROXIES` / `UPLOAD_DIR` / `UPLOAD_MAX_BYTES` / `SITE_TIMEZONE`，未提交）
- `backend/package.json`
- `backend/package-lock.json`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20261224120000_v11_state_tables/migration.sql`
- `backend/uploads/.gitkeep`
- `backend/src/main.ts`
- `backend/src/app.module.ts`
- `backend/src/common/utils/client-ip.util.ts`
- `backend/src/common/utils/revalidate.util.ts`
- `backend/src/common/filters/http-exception.filter.ts`
- `backend/src/common/services/state-cleanup.service.ts`
- `backend/src/auth/auth.module.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/admin-auth.guard.ts`
- `backend/src/auth/login-rate-limiter.ts`
- `backend/src/posts/posts.service.ts`
- `backend/src/posts/public-posts.controller.ts`
- `backend/src/posts/view-dedup.service.ts`
- `backend/src/categories/categories.service.ts`
- `backend/src/tags/tags.service.ts`
- `backend/src/settings/settings.service.ts`
- `backend/src/uploads/uploads.module.ts`
- `backend/src/uploads/uploads.controller.ts`
- `backend/src/uploads/uploads.service.ts`

### 前端
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/next.config.mjs`
- `frontend/src/lib/api-client.ts`
- `frontend/src/lib/types.ts`
- `frontend/src/lib/seo.ts`
- `frontend/src/lib/draft-storage.ts`
- `frontend/src/lib/cache-toast.ts`
- `frontend/src/app/api/revalidate/route.ts`
- `frontend/src/app/sitemap.ts`
- `frontend/src/app/rss.xml/route.ts`
- `frontend/src/app/(public)/page.tsx`
- `frontend/src/app/(public)/about/page.tsx`
- `frontend/src/app/(public)/search/page.tsx`
- `frontend/src/app/(public)/archives/page.tsx`
- `frontend/src/app/(public)/posts/[slug]/page.tsx`
- `frontend/src/app/(public)/categories/[slug]/page.tsx`
- `frontend/src/app/(public)/tags/[slug]/page.tsx`
- `frontend/src/app/admin/(protected)/layout.tsx`
- `frontend/src/app/admin/(protected)/posts/page.tsx`
- `frontend/src/app/admin/(protected)/categories/page.tsx`
- `frontend/src/app/admin/(protected)/tags/page.tsx`
- `frontend/src/app/admin/(protected)/settings/page.tsx`
- `frontend/src/components/admin/PostEditor.tsx`
- `frontend/src/components/admin/confirm-dialog.tsx`
- `frontend/src/components/admin/UnsavedChangesContext.tsx`
- `frontend/src/components/public/SiteHeader.tsx`
- `frontend/src/components/public/SiteFooter.tsx`

### 工程与自测
- `.gitignore`
- `scripts/selftest-v1.1.mjs`
- `scripts/DELIVERY-REPORT-v1.1.md`

依赖锁定：后端 `file-type@^16.5.4`（实测安装版本 16.5.4，CommonJS `fromBuffer` 可用）、`@nestjs/schedule@^4.1.2`、`@nestjs/serve-static@^4.0.2`；前端 `feed@^4.2.2`、`dayjs@^1.11.13`、`use-debounce@^10.0.4`、`sonner@^1.7.1`、`@radix-ui/react-alert-dialog@^1.1.2`、`lucide-react@^0.468.0`。后端归档聚合另装 `dayjs`。

存量 5 个衔接点已按 1.3 处理：`trust proxy` + `req.ip`、FormData 不设默认 Content-Type、Multer 超限映射 400、`sort=latest`、`buildAlternates`。

## 增量迁移与启动命令

```sh
docker compose up -d mysql
cd backend
# 本机 npm 若走 127.0.0.1:7890 且代理未开：npm install --proxy=null --https-proxy=null
npm install --proxy=null --https-proxy=null
npx prisma migrate deploy
npm run build
npm run start:prod
```

```sh
cd frontend
npm install --proxy=null --https-proxy=null
npm run build
npm run start
```

开发态：backend `npm run start:dev`，frontend `npm run dev`。

本地 `.env` 已写入：

```
TRUSTED_PROXIES="127.0.0.1,::1"
UPLOAD_DIR="./uploads"
UPLOAD_MAX_BYTES=5242880
SITE_TIMEZONE="Asia/Shanghai"
```

当前本机：MySQL 容器 `blog_mvp_mysql` healthy，backend `:4000` health ok，frontend `:3000` HTTP 200。

自测账号：`admin` / `ChangeMe_2026!`

## 回归与 v1.1 自测结果

存量 `node scripts/selftest-6.3.mjs`：**33/33 通过**。

说明：直接复跑时库内已有 `tech` / `lock-test` / `xss-test` 等上次自测残留，会先出现 409。清理 `posts` / `categories` / `tags` 后复跑 33/33。v1.1 自测结束后再次清理并复跑，仍为 **33/33，失败项：无**。6.3 末尾会触发登录锁定，后续自测前执行了 `DELETE FROM login_rate_limits`。

新增 `node scripts/selftest-v1.1.mjs`：**34/34 通过，失败项：无**。覆盖 6.3 全部 6 大验证点，均为真实请求 / 真实重启 / 真实 Chrome 交互：

1. 稳定性持久化
   - 通过。登出后重启后端，旧 Cookie 写接口仍 401。
   - 通过。429 锁定后重启仍 429。
   - 通过。阅读 +1 后重启，30 分钟内同访客不重复计数。

2. 可信代理
   - 通过。`TRUSTED_PROXIES=""` 时伪造不同 `X-Forwarded-For` 连错 5 次，第 6 次 429。
   - 通过。`TRUSTED_PROXIES="127.0.0.1,::1"` 时 IP A 锁定不影响 IP B。因限流键同时包含 `user:{username}`，该项使用不同用户名隔离用户名锁，只验证 IP 维度。
   - 通过。IP A 与 IP B 访问同一文章各 +1。
   - 通过。`X-Forwarded-For: 9.9.9.9, 203.0.113.1` 识别为 `203.0.113.1`。
   - 测完已把本地 `TRUSTED_PROXIES` 恢复为 `127.0.0.1,::1` 并重启后端。

3. revalidate 失败兜底
   - 通过。模拟 `/api/revalidate` 返 500，保存仍 201，`revalidated=false`，`cacheWarning=保存已成功，前台页面将在 60 秒内自动同步`。
   - 通过。后端错误日志含 `"attempts":3`。
   - 通过。前端 sonner 警告 Toast 出现该文案。

4. 上传
   - 通过。未登录上传 401。
   - 通过。合法 PNG/JPG/WebP/GIF 均 201，`:4000` 与 `:3000/uploads` 可访问，响应含 `X-Content-Type-Options: nosniff`。
   - 通过。6MB、svg、txt、文本改名 `evil.png` 全部 400；超限文案为「文件大小超过 5 MB 上限」。
   - 通过。失败上传后磁盘无脏文件。
   - 通过。`../../evil.png` 返回 `/uploads/YYYY/MM/{uuid}.png`，无路径穿越。

5. 防丢稿
   - 通过。输入停 2.5s 刷新出现恢复横幅，恢复后标题与正文 100% 还原，保存后横幅消失。
   - 通过。新建与不同文章草稿隔离。
   - 通过。登出后 `blog_draft_v1:*` 被清空。
   - 通过。禁用 localStorage 时编辑保存正常。

6. 归档与 RSS
   - 通过。`/archives` 仅 published，置顶旧文按真实 `published_at` 排序。
   - 通过。375px 下 `scrollWidth=clientWidth=375`，无横向溢出。
   - 通过。sitemap 含 `/archives`。
   - 通过。`/rss.xml` 200，`Content-Type: application/xml; charset=utf-8`，特殊字符以 CDATA 输出且 XML 可解析，条目 <=20。
   - 通过。临时下线全部已发布文章后，RSS 仍 200 且为空 channel；随后已恢复发布状态。
   - 通过。首页与详情 head 含 `/rss.xml`。

浏览器复核：首页可见「归档」与页脚 RSS；`/archives` 显示「共 2 篇」；后台新建页可见封面 URL、上传封面、插入图片。

## 遗留风险

- 登录限流同时按 `ip:{ip}` 与 `user:{username}` 计数。同一用户名在任一 IP 连错 5 次后，其他 IP 登录该用户名仍会 429，这是防爆破设计，不是代理识别失败。
- `TRUSTED_PROXIES` 必须与实际反代一致。公网直连应留空，否则客户端可伪造 `X-Forwarded-For`。本机 Next rewrite 场景保持 `127.0.0.1,::1`。
- 上传文件落在本地 `backend/uploads`，无媒体库、无对象存储、无图片处理。磁盘需自行备份。
- revalidate 连续 3 次失败时写接口仍返回成功，前台最多约 60 秒 ISR 延迟。
- 本机 npm 默认代理 `127.0.0.1:7890`；代理未开时需 `--proxy=null --https-proxy=null`。
- 未做生产部署；本地 `.env` 密钥不要用于生产。
- 自测会写入文章、上传文件和状态表记录。6.3 依赖干净的 slug/分类名，复跑前需清理上次残留。
