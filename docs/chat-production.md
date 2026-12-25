# 浮绒聊天首版：生产配置说明

本次交付停在本地验证。下面的步骤留给后续接手人，不要在本次任务中执行正式 Cloudflare 变更。

## 1. D1 迁移

在 `cloudflare/plm-cloud-backup` 执行：

```bash
npx wrangler d1 execute plm-cloud-backup-db --remote --file=./migrations/2026-12-25-chat.sql
```

也可以执行完整 `schema.sql`。聊天表均为 `CREATE TABLE IF NOT EXISTS`，不会改动现有备份、公告和旧版脚本表。

开通账号（默认关闭）：

```sql
INSERT INTO chat_accounts (account_id, display_name, chat_enabled, image_bytes_used, created_at, updated_at)
VALUES ('PLM账号ID', '显示名', 1, 0, unixepoch()*1000, unixepoch()*1000)
ON CONFLICT(account_id) DO UPDATE SET chat_enabled = 1, updated_at = unixepoch()*1000;
```

也可以在管理后台 `/admin#chat-access` 手动添加并开通，或用已有 `API_KEY` / 管理员会话调用：

```http
GET /chat/admin/accounts
x-api-key: <API_KEY>

POST /chat/admin/access
x-api-key: <API_KEY>
content-type: application/json

{ "accountId": "PLM账号ID", "displayName": "显示名", "enabled": true }
```

未登录管理员且未携带 `API_KEY` 时，上述接口返回 401。

用户身份取自现有 Worker PLM 校验签发的账号 ID（token `sub`），不使用客户端自行填写的名字。

## 2. Durable Objects

`wrangler.toml` 已声明：

- binding: `CHAT_HUB`
- class: `ChatUserHub`
- migration tag: `v1-chat-hub`（`new_sqlite_classes`）

首次发布含 Durable Object 的 Worker 时，需要这次 migration。实时连接路径为 `GET /chat/ws?ticket=...`。票据由已登录且已开通聊天的账号通过 `POST /chat/ws-ticket` 领取，60 秒内有效且一次性使用。

## 3. 独立私有 R2 桶

创建与备份桶分离的私有桶，不要打开公共访问：

```bash
npx wrangler r2 bucket create plm-chat-images
```

绑定：

- binding: `CHAT_IMAGES`
- bucket: `plm-chat-images`

D1 只保存 `image_id`、会话、上传者、R2 key、MIME 和大小。读取 `GET /chat/images/:id` 时校验登录身份和会话成员。

## 4. 环境变量

| 名称 | 默认 | 说明 |
| --- | --- | --- |
| `CHAT_IMAGE_MAX_BYTES` | `5242880` | 单张图片上限 |
| `CHAT_IMAGE_ACCOUNT_QUOTA_BYTES` | `209715200` | 每个账号累计图片用量上限 |
| `WORKER_TOKEN_SECRET` | 已有 | 继续用于 PLM 身份交换 |
| `API_KEY` | 已有 | 用于 `/chat/admin/access` 和 `/chat/admin/accounts` |
| `ADMIN_PASSWORD` / `ADMIN_SESSION_SECRET` | 已有 | 管理后台登录后可在 `/admin#chat-access` 管理聊天权限 |

Worker 会校验 JPEG / PNG / GIF / WEBP 文件头。上传成功但消息未保存的图片保持 `pending`，定时任务会清理超过 1 小时的遗留文件。

## 5. 兼容性

现有 `/backup/*`、`/notifications`、`/remote-api/*` 和旧版脚本接口保持不变。未开通聊天的账号调用 `/chat/status` 只返回 `enabled: false`，不会建立实时连接。

## 6. 本地验证

```bash
cd cloudflare/plm-cloud-backup
npx wrangler d1 execute plm-cloud-backup-db --local --file=./schema.sql
npx wrangler dev --local --port 8787
node ../../scripts/chat-local-verify.cjs
node ../../scripts/chat-admin-verify.cjs
```

本地 `.dev.vars` 需要 `WORKER_TOKEN_SECRET`、`API_KEY`、`ADMIN_PASSWORD` 和 `ADMIN_SESSION_SECRET`，不要提交该文件。
