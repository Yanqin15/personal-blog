# 个人博客 v1.2 独立验收打回修复 R1

基线提交：`9c787758141a7e2d1c63e73857dd5f52b7b3487b`。动手前工作区干净。代码目录仅 `C:\Users\Administrator\orca\projects\personal-blog`。未改 Aegis 或其他目录，未碰 goby 工作区，未开 PR，未推远程，未改 git config。

## 1. 复现结果

修复前按验收步骤实测，4 个缺陷均可复现。

### BUG-001 生产配置门禁未拦截占位和弱密钥

其余生产变量合法：`NODE_ENV=production`、`COOKIE_SECURE=true`、`DEFAULT_SITE_URL=https://blog.example.com`，以及足够长且不含弱标记的 `JWT_SECRET`、`REVALIDATE_SECRET`。分别单独注入后启动 `node dist/main.js`：

1. `ADMIN_PASSWORD=replace-with-strong-admin-password`：进入 Nest 初始化，日志出现 `Starting Nest application`，门禁未报原因。
2. `ADMIN_PASSWORD=password123456`：同样进入 Nest 初始化。
3. `DATABASE_URL=mysql://blog_user:replace-with-strong-db-password@127.0.0.1:3306/blog_mvp?charset=utf8mb4`：同样进入 Nest 初始化。
4. `JWT_SECRET=change-me-in-production-xxxxxxxxxxxx`：同样进入 Nest 初始化。

当时根因是弱标记缺少带连字符的 `change-me`，`DATABASE_URL` 只检查 `blog_pass_change_me` / `root_pass_change_me`，`ADMIN_PASSWORD` 只检查长度和少量固定弱口令。

### BUG-002 深色模式 Markdown 代码块对比度不足

深色主题打开 `/posts/accept-long-toc` 和后台编辑器预览 `/admin/posts/160`。`pre` 计算背景为 `rgb(241, 245, 249)`，浅色底叠浅色高亮；代码正文最低 token 对比度约 1.4:1，关键字约 2.3:1。根因是深色主题 `--primary` 为浅色，`.prose-blog pre` 使用 `bg-primary`，同时只引入了 `highlight.js/styles/github-dark.css`。

### BUG-003 桌面端文章详情页右侧 TOC 未固定

桌面宽度 1280px 与 1920px 打开含多节 H2/H3 的长文，滚动到 `scrollY=1800` 后，侧栏 `position` 为 `static`，目录 `top` 约 `-1699`，已滚出视口。根因是桌面 `aside` 只有 `hidden lg:block`，没有 sticky。

### BUG-004 后台浅色模式删除轮廓按钮对比度略低于 4.5:1

浅色主题下，标签、可删除分类，以及文章列表轮廓删除按钮前景 `rgb(220, 38, 38)`、背景 `rgb(247, 246, 243)`，实测约 4.47:1。文章桌面 ghost 删除按钮当时在白底上约 4.83:1。

## 2. 修复点

- BUG-001：弱标记补上 `change-me`；`DATABASE_URL` 与 `ADMIN_PASSWORD` 都走弱标记检查；管理员密码额外拦截 `.env.production.example` 占位值和 `password123456`。开发环境仍直接跳过生产门禁。`backend/.env.example` 未改。
- BUG-002：去掉 `pre` 的 `bg-primary` / `text-primary-foreground`，代码块底色和前景交给高亮主题。新增 `frontend/src/app/hljs-themes.css`，浅色用 GitHub，深色用 GitHub Dark 并限定在 `.dark`。高亮引擎仍是 rehype-highlight。为达到 4.5:1，浅色 builtin 从 `#e36209` 调到 `#c2410c`，深色 section 从 `#1f6feb` 调到 `#58a6ff`。
- BUG-003：桌面目录改为 `lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`。公开顶栏本身不吸顶；标题原有 `scroll-mt-24`，点击后标题停在约 96px。移动端折叠目录未改。
- BUG-004：文章、标签、分类删除按钮浅色文字由 `text-red-600` 改为 `text-red-700`，hover 同步为 `text-red-800`。深色仍用 `dark:text-red-400`。删除交互未改。

## 3. 改动文件

- `backend/src/common/utils/production-env.util.ts`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/hljs-themes.css`
- `frontend/src/app/globals.css`
- `frontend/src/app/(public)/posts/[slug]/page.tsx`
- `frontend/src/app/admin/(protected)/posts/page.tsx`
- `frontend/src/app/admin/(protected)/tags/page.tsx`
- `frontend/src/app/admin/(protected)/categories/page.tsx`
- `scripts/selftest-v1.2.mjs`
- `scripts/DELIVERY-REPORT-v1.2-r1.md`

## 4. 修复后复测

后端 `npm run build`、前端 `npm run build` 均成功。复测时 MySQL `blog_mvp_mysql` healthy，backend `:4000` health ok，frontend `:3000` 返回 200。

### BUG-001

4 个拒绝用例均在门禁阶段以退出码 1 结束，且未出现 `Starting Nest application`：

- 占位管理员密码：`ADMIN_PASSWORD is too weak or contains a placeholder marker in production`
- `password123456`：同上
- 占位 `DATABASE_URL`：`DATABASE_URL must not contain default or placeholder passwords in production`
- `JWT_SECRET=change-me-in-production-xxxxxxxxxxxx`：`JWT_SECRET and REVALIDATE_SECRET must not contain weak placeholder markers in production`

合法生产对照进入 Nest 初始化。该对照随后因对照库密码不是本机 MySQL 密码而认证失败，这发生在门禁之后。开发环境用本地占位配置启动成功，未被生产门禁误伤。

### BUG-002

- 深色文章详情：代码块背景 `rgb(13, 17, 23)`，正文对比度 12.26:1，最低 token 对比度 7.51:1。
- 浅色文章详情：代码块背景白色，正文对比度 14.67:1，最低 token 对比度 4.57:1。
- 深色后台编辑器预览：代码块背景同为 `rgb(13, 17, 23)`，最低 token 对比度 7.51:1。

### BUG-003

- 1280px 滚动后：侧栏 `sticky`，目录 `top=96`，仍在视口内；点击目录后 hash 为对应 `user-content-` 标题，标题 `top=96` 且可见。
- 1920px 滚动后：侧栏 `sticky`，目录 `top=96`，仍在视口内，当前章节高亮仍在。
- 390px 移动端：桌面侧栏 `display:none`，折叠目录默认收起，展开后可点到第 6 节，标题进入视口。代码复制按钮仍在。

### BUG-004

浅色模式实测：

- `/admin/posts` 桌面 ghost 删除：`rgb(185, 28, 28)` / `rgb(255, 255, 255)`，6.47:1
- `/admin/posts` 轮廓删除：`rgb(185, 28, 28)` / `rgb(247, 246, 243)`，5.99:1
- `/admin/tags` 删除：5.99:1
- `/admin/categories` 可删除按钮：5.99:1

深色模式实测：文章 ghost 5.69:1，文章轮廓 / 标签 / 分类 6.39:1。分类在仍有文章时删除按钮保持禁用，这是原有交互。

## 5. 自测

自测前已快照开发库。真实复跑结果：

- `scripts/selftest-6.3.mjs`：33/33
- `scripts/selftest-v1.1.mjs`：41/41
- `scripts/selftest-v1.2.mjs`：29/29

`scripts/selftest-v1.2.mjs` 新增 4 个生产拒绝启动用例、1 个合法生产门禁对照、1 个开发环境启动对照，以及 sticky 目录、深浅色代码块 CSS、删除按钮 `text-red-700` 检查。

自测结束后已恢复开发库快照，清理自测上传文件，登录锁定已清除。`backend/.env` 与自测前一致，`TRUSTED_PROXIES` 仍为 `127.0.0.1,::1`。恢复后前台曾继续显示自测写入的缓存页，已按站点 revalidate 接口刷新 `posts`、`post:accept-long-toc`、`taxonomies`、`sitemap`、`settings`。刷新后 `/posts/accept-long-toc` 标题回到「验收长文代码与目录」，正文含分节、代码块和复制按钮。预览文章已恢复为已发布。未删除仍被正文引用的上传图；恢复后的正文没有引用上传图。v1.1 自测重启过后端，当前 `:4000` health 仍为 ok，`:3000` 仍返回 200。

## 6. 仍存在的风险

- 合法生产对照使用的数据库密码不是本机开发库密码，门禁通过后仍会因认证失败退出。这不影响门禁结论。
- 本机开发库密码仍含 `change_me`，只适合 `NODE_ENV=development`。生产启动会被新门禁拒绝，这是预期行为。
- 后台设置页仍有 `text-red-600`，不在这次 4 个缺陷范围内，未改。
- 自测里的目录检查读取的是页面 HTML 中的 sticky 类名；1280/1920 滚动后目录是否留在视口，以浏览器实测为准。
- 分类删除按钮在分类仍有文章时禁用，禁用态使用原有透明度，不按可点击红色按钮测量。
