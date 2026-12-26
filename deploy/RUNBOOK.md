# 个人博客生产部署手册

单机 Docker Compose + Caddy 反向代理。公网 HTTPS 依赖真实域名解析到这台机器，并由 Caddy 自动申请证书。本机若没有公网域名，只能完成镜像构建、健康检查、回滚和弱密钥拒绝启动，不能视为已经签发公网证书。

## 1. 准备

1. 安装 Docker 与 Docker Compose。
2. 复制环境模板：`copy .env.production.example .env.production`（Linux/macOS 用 `cp`）。
3. 把所有 `replace-with-...` 换成足够强的真实值。`JWT_SECRET` 与 `REVALIDATE_SECRET` 均不少于 32 位且不能相同。
4. `SITE_DOMAIN` 填真实域名，`DEFAULT_SITE_URL` 与 `NEXT_PUBLIC_SITE_URL` 填 `https://真实域名`。
5. `TRUSTED_PROXIES` 保持 `127.0.0.1,::1,172.28.0.0/24`。
6. `COOKIE_SECURE=true`。

示例模板里的占位值会被生产启动门禁拒绝，不能直接用于上线。

## 2. 启动

```sh
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

依赖顺序：MySQL healthy → backend healthy → frontend healthy → Caddy。

仅 Caddy 映射宿主机 `80`、`443`、`443/udp`。MySQL、backend、frontend 不映射宿主机端口。网段为 `172.28.0.0/24`。

健康检查：

```sh
docker compose -f docker-compose.prod.yml --env-file .env.production ps
docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>r.text()).then(console.log)"
```

浏览器访问 `https://真实域名`。Caddy 会覆盖 `X-Forwarded-For`，并直出 `/uploads/*`。

## 3. 生产启动门禁

`NODE_ENV=production` 时，后端遇到任一违规会立即退出：

1. `JWT_SECRET` 与 `REVALIDATE_SECRET` 长度均 ≥ 32，两者不得相等，转小写后不得包含 `replace-with`、`change_me`、`changeme`、`example`、`123456`、`secret_key`。
2. `DATABASE_URL` 不得包含 `blog_pass_change_me` 或 `root_pass_change_me`。
3. 若配置了 `ADMIN_PASSWORD`，长度 ≥ 12，且不得等于 `ChangeMe_2026!`、`admin123`、`12345678`。
4. `COOKIE_SECURE` 必须为 `true`。
5. `TRUSTED_PROXIES` 不得为空。
6. `DEFAULT_SITE_URL` 必须以 `https://` 开头，主机名不得为 `localhost`、`127.0.0.1`、`0.0.0.0`。

生产启动时若库内 `site_url` 仍含 localhost / 127.0.0.1 或非 https，会自动纠正为 `DEFAULT_SITE_URL`。生产环境更新 `siteUrl` 时，非 https 或含 localhost / 127.0.0.1 返回 400。

## 4. 备份与恢复

备份目录不得放进 `public` 或 `uploads`。脚本使用 `umask 077`。

```sh
# Git Bash / Linux
BACKUP_DIR=./backups RETENTION_DAYS=14 bash deploy/scripts/backup.sh
bash deploy/scripts/restore.sh backups/<batch>
```

`backup.sh` 会导出 MySQL 与 uploads，校验文件非空、`gzip -t`、解压后含 `CREATE TABLE`，并写 sha256 manifest。全部通过后才删除超过保留天数的旧备份。

`restore.sh` 先 `sha256sum -c`，失败立即中止，再导入数据库并解压 uploads。

空白库演练：

```sh
node deploy/scripts/drill-backup-restore.mjs
```

Windows 上请用 Git Bash 执行 `.sh`，或由上述 Node 演练脚本调用 Git Bash。

建议每日定时跑 `backup.sh`。可配置 `ALERT_WEBHOOK_URL`，失败时 POST 告警。

## 5. 回滚

1. 保留上一版镜像标签，例如 `personal-blog-backend:prev`、`personal-blog-frontend:prev`。
2. 回滚应用：

```sh
docker compose -f docker-compose.prod.yml --env-file .env.production stop backend frontend caddy
docker tag personal-blog-backend:prev personal-blog-backend:latest
docker tag personal-blog-frontend:prev personal-blog-frontend:latest
docker compose -f docker-compose.prod.yml --env-file .env.production up -d backend frontend caddy
```

3. 若必须回滚数据，先停写，再用 `restore.sh` 还原最近一次通过校验的备份。

本期无破坏性数据库 schema 变更。后端启动时执行 `prisma migrate deploy`。

## 6. 本机无公网域名时

不要把本地演练写成已经签发公网证书。可用 `docker-compose.prod.drill.yml` 叠加本地 Caddyfile，仅验证反向代理与健康检查：

```sh
docker compose -f docker-compose.prod.yml -f docker-compose.prod.drill.yml --env-file .env.production up -d --build
```

公网 HTTPS 仍待真实域名解析到服务器后再由 Caddy 申请证书。
