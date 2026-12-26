# 个人博客 MVP

MySQL 8.0 + NestJS + Next.js 个人博客。基线：不做评论、图片上传到本地持久目录、环境变量初始化单管理员、物理删除 + archived、浅色/深色切换。

## 启动

```sh
docker compose up -d mysql
```

等待 MySQL 健康后：

```sh
cd backend
copy .env.example .env
# 将 JWT_SECRET、REVALIDATE_SECRET 换成足够长的本地随机值
npm install
npx prisma migrate deploy
npm run build
npm run start:prod
```

开发态：`npm run start:dev`

```sh
cd frontend
copy .env.example .env.local
# REVALIDATE_SECRET 必须与后端一致
npm install
npm run build
npm run start
```

开发态：`npm run dev`

浏览器访问 http://localhost:3000 。后台：http://localhost:3000/admin/login

默认管理员见 `backend/.env.example`（仅本地自测）。

## 忘记密码

```sh
cd backend
npm run admin:reset-password -- --username admin --password "NewStrongPassword_123!"
```

该命令会更新密码哈希并将 `token_version` 加 1，已签发 JWT 全部失效。

## 上线与回滚

1. 备份 MySQL：`mysqldump -u... blog_mvp > backup.sql`
2. 配置生产环境变量（强随机 `JWT_SECRET` / `REVALIDATE_SECRET`，`COOKIE_SECURE=true`，真实 `site_url`）
3. `npx prisma migrate deploy` 后构建并启动后端，确认 `GET /api/v1/health`
4. 构建并启动前端，验证登录、写文、发布
5. 首期回滚：停止前后端进程；如需数据回滚则还原备份

## 说明

- 浏览器请求同源 `/api/v1/*`，由 Next.js rewrites 转发到后端 `4000`
- 图片上传写入本地持久目录 `backend/uploads`（可用 `UPLOAD_DIR` 调整），通过 `/uploads/...` 访问
- 登录吊销、登录限流、阅读去重分别写入 MySQL 的 `revoked_tokens`、`login_rate_limits`、`post_view_dedups`，后端重启后仍然有效
- 登录防爆破仅锁来源 IP：15 分钟内同一 IP 连续失败达到 5 次返回 429，并锁定 15 分钟
- 同一访客在 30 分钟去重窗口内对同一篇文章只计 1 次阅读。强制全员下线请走 CLI 重置或递增 `token_version`
