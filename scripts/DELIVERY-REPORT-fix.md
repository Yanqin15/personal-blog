# 个人博客代码合理性整改与第三方组件补齐交付报告

范围：高优缺陷修复 + 第三方组件补齐。登录防爆破仅锁来源 IP。主体栈保持 MySQL 8.0 + NestJS + Prisma + Next.js。未提交 git，未开 PR。

## 实际变更/新增文件

### 后端
- `backend/package.json`
- `backend/package-lock.json`
- `backend/src/load-env.ts`
- `backend/src/main.ts`
- `backend/src/app.module.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/login-rate-limiter.ts`
- `backend/src/common/utils/markdown-text.util.ts`
- `backend/src/common/services/state-cleanup.service.ts`
- `backend/src/common/filters/http-exception.filter.ts`
- `backend/src/health.controller.ts`
- `backend/src/uploads/uploads.service.ts`
- `backend/src/posts/posts.service.ts`
- `backend/src/posts/admin-posts.controller.ts`
- `backend/src/categories/categories.controller.ts`
- `backend/src/categories/categories.service.ts`
- `backend/src/tags/tags.controller.ts`
- `backend/src/tags/tags.service.ts`
- `backend/src/settings/settings.controller.ts`
- `backend/src/settings/settings.service.ts`

### 前端
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/.env.example`
- `frontend/src/lib/datetime.ts`
- `frontend/src/lib/types.ts`
- `frontend/src/lib/markdown.ts`
- `frontend/src/components/admin/form-dialog.tsx`
- `frontend/src/components/admin/PostEditor.tsx`
- `frontend/src/components/public/MarkdownBody.tsx`
- `frontend/src/components/public/SafeImage.tsx`
- `frontend/src/components/public/PostCard.tsx`
- `frontend/src/app/api/revalidate/route.ts`
- `frontend/src/app/admin/login/page.tsx`
- `frontend/src/app/admin/(protected)/layout.tsx`
- `frontend/src/app/admin/(protected)/page.tsx`
- `frontend/src/app/admin/(protected)/posts/page.tsx`
- `frontend/src/app/admin/(protected)/posts/[id]/page.tsx`
- `frontend/src/app/admin/(protected)/settings/page.tsx`
- `frontend/src/app/admin/(protected)/categories/page.tsx`
- `frontend/src/app/admin/(protected)/tags/page.tsx`
- `frontend/src/app/(public)/posts/[slug]/page.tsx`
- `frontend/src/app/(public)/categories/[slug]/page.tsx`
- `frontend/src/app/(public)/tags/[slug]/page.tsx`

### 自测与报告
- `README.md`
- `scripts/selftest-v1.1.mjs`
- `scripts/DELIVERY-REPORT-fix.md`

依赖实测：后端 `markdown-it@15.2.1`（CommonJS `require` 可用）、`@nestjs/mapped-types@2.1.1`、`ms@2.1.3`；前端 `@radix-ui/react-dialog@1.3.7`。未把前端 `remark-parse@11` 装进后端。本地 `.env` 密钥保持原值，启动校验仍要求 `JWT_SECRET` 长度至少 32。

## 安装与启动命令

本机 npm 默认代理 `127.0.0.1:7890` 未开时，安装临时绕过代理：

```sh
cd backend
npm install markdown-it @nestjs/mapped-types ms --proxy=null --https-proxy=null --registry=https://registry.npmmirror.com
npm install -D @types/markdown-it @types/ms --proxy=null --https-proxy=null --registry=https://registry.npmmirror.com
npm run build
npm run start:prod

cd ../frontend
npm install @radix-ui/react-dialog --proxy=null --https-proxy=null --registry=https://registry.npmmirror.com
npm run build
npm run start
```

本地服务：MySQL 容器 `blog_mvp_mysql` 端口 3306，后端 `:4000`，前端 `:3000`。

## 构建结果

- `backend`：`npm run build`（`nest build`）退出码 0，无 TypeScript 报错。
- `frontend`：`npm run build`（`next build`）退出码 0。`Compiled successfully`，静态页 18/18 生成完成。

## 自测结果

自测前导出库快照；`selftest-6.3.mjs` 需要固定 slug，因此先清掉会撞车的存量夹具后再跑。两套自测结束后按快照还原，并清理测试产生的登录锁定记录。`backend/.env` 的 `TRUSTED_PROXIES` 与 `FRONTEND_INTERNAL_URL` 已回到测试前取值。

- `node scripts/selftest-6.3.mjs`：`SUMMARY 33/33 passed`
- `node scripts/selftest-v1.1.mjs`：`SUMMARY 41/41 passed`
  - 后台文章列表 `page/pageSize` 分页
  - 重复 `tagIds` 去重后可保存
  - markdown-it 摘要不再残留 `| A | B |` 表格碎片
  - 仅锁 IP：同 IP 第 6 次 429，锁定键仅为 `ip:`
  - 经 `:3000` rewrite 的客户端 IP 核对为 `ip:127.0.0.1`
  - Open Redirect 非法 `redirect=https://evil.example` 登录后落到 `/admin`
- `node scripts/check-toc-anchors.mjs`：TOC 锚点对齐，正文无 script / javascript: / onerror。
- 还原后现有测试文 `xss-test` 摘要为：`重复标题 重复标题 A B 1 2 console.log(1) 恶意链接 image`，首页不再出现 `| A | B |`。

浏览器核验（Orca 内置浏览器，`:3000`）：
- 首页日期 `2026/12/24`，XSS 测试文摘要无表格碎片。
- 后台文章 `page=1&pageSize=1` 只显示 1 行，并出现分页。
- 分类/标签「新建」打开 Radix dialog；分类删除打开 ConfirmDialog，取消后数据仍在。
- 设置页「新增一行」出现名称与 URL 输入，刷新后未保存行消失。
- `/admin/posts/abc` 返回 404「页面不存在」。

数据还原后库内文章为 `neighbor-post` published、`lock-test` draft、`tagged-post` draft、`xss-test` published。登录锁定表为空。`backend/uploads` 仅保留仍被正文引用的 `2026/12/f82af10a-eff1-46b1-94b8-83e0d2576d27.png`。

## 遗留风险

- `README.md` 已按当前行为更新：图片为本地持久目录上传，登录吊销、登录限流、阅读去重落库，登录防爆破仅锁来源 IP。
- 登出 jti 吊销与 30 分钟阅读去重分别写入 `revoked_tokens` 与 `post_view_dedups`，后端重启后不会按进程内存清空。
- 仅锁来源 IP，分布式多 IP 撞库依赖管理员强密码。
- 公开搜索仍是 SQL `LIKE`，未改成全文检索。
- 摘要在保存时写入；旧文章需重新保存才会按 markdown-it 规则更新。本次还原后的 `xss-test` 已是新摘要。
- 空 RSS 用例会短暂把当时已发布文章改为 archived，脚本 `finally` 会按快照还原状态和 version。
- 本机经 Next rewrite 访问时，客户端 IP 记为 `127.0.0.1`。
- 首页在空 RSS 还原后偶发一次 `ECONNRESET`，自测脚本已加重试。
