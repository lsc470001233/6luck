# 6luck · 双色球开奖同步与智能查奖（Cloudflare Workers）

基于 **Cloudflare Workers + D1 + Workers AI + Hono + React** 构建的中国福利彩票双色球开奖查询与查奖工具，前后端一体化部署在单个 Cloudflare Worker 上。

## 核心功能

- **自动拉取双色球开奖信息（在线可配置）**：
  - 支持在页面「设置 → 开奖数据源与拉取时间」中随时编辑**数据源优先级**（福彩官网 / 500 彩票网 / 自定义 JSON 接口或反代地址）、**每次拉取期数**、**自动同步开关**以及**北京时间的拉取星期与时间点**（默认周二、四、日 21:30 / 22:00 / 22:30）。
  - 底层通过 Cloudflare Cron Trigger 每 15 分钟唤醒一次（`*/15 * * * *`）并按你在 D1 中保存的北京时间计划精确触发，修改时间无需重新部署。
- **双引擎拍照识图（OCR）**：
  - 默认使用 **Cloudflare Workers AI** 视觉模型（无需额外账号）。
  - 在页面「设置」中可配置任意 **OpenAI 兼容视觉 API**（如通义千问 VL、Gemini、GPT-4o-mini 等），并自由切换优先级（`优先 Workers AI` / `优先外部 API` / `仅 Workers AI` / `仅外部 API`），主引擎失败自动回退。
  - 外部 API 配置加密存储在 D1 中，多设备共享；识别结果先展示在核对列表中，人工确认后再算奖。
- **全玩法高精度算奖**：支持 **单式、复式、胆拖、多倍** 及单票多注，自动匹配一至六等奖，结合当期真实一/二等奖浮动奖金计算 **税前总额、应扣个税（单注超 1 万元扣 20%）与税后实得**。
- **访问控制**：浏览开奖和手动算奖公开可用；修改设置、拍照识图和手动同步开奖受环境变量 `ADMIN_PASSWORD` 保护，防止他人盗刷 AI 额度。

---

## 一、推送到 GitHub 新仓库

1. 在 GitHub 上新建一个空仓库（例如命名为 `6luck`，**不要**勾选初始化 README / .gitignore）。
2. 在本项目根目录执行以下命令初始化 Git 并推送：

```bash
cd /www/wwwroot/6luck

git init -b main
git add .
git commit -m "feat: initial 6luck ssq checker on cloudflare workers"

# 将下面的地址替换为你刚创建的 GitHub 仓库地址
git remote add origin https://github.com/<你的用户名>/6luck.git
git push -u origin main
```

---

## 二、通过 Cloudflare 关联 GitHub 自动部署（推荐）

Cloudflare Workers 原生支持连接 GitHub 仓库，每次 `git push` 自动构建并部署。首次配置只需完成以下 4 步：

### 第 1 步：在 Cloudflare 创建 D1 数据库并更新 `database_id`

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 左侧菜单进入 **Storage & Databases → D1 SQL Database**，点击 **Create**。
3. 数据库名称填写 `sixluck-db`，地区选择离你较近的区域（例如 Asia Pacific），点击创建。
4. 创建完成后，在数据库详情页复制 **Database ID**（一串 UUID）。
5. 打开本仓库的 `wrangler.jsonc`，将 `database_id` 替换为你刚复制的真实 UUID：

```jsonc
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "sixluck-db",
      "database_id": "这里替换为你的真实 D1 Database ID",
      "migrations_dir": "migrations"
    }
  ],
```

6. 提交并推送这一改动到 GitHub：

```bash
git add wrangler.jsonc
git commit -m "chore: configure cloudflare d1 database_id"
git push
```

### 第 2 步：在 Cloudflare Workers 导入 GitHub 仓库

1. 左侧菜单进入 **Compute (Workers) → Workers & Pages**，点击 **Create**。
2. 选择 **Import a repository**（连接 GitHub 账号并选中你的 `6luck` 仓库）。
3. 配置构建与部署参数：
   - **Project name**：`6luck`（与 `wrangler.jsonc` 中的 `name` 保持一致）
   - **Build command**：
     ```bash
     npm run build
     ```
   - **Deploy command**：
     ```bash
     npx wrangler d1 migrations apply sixluck-db --remote && npx wrangler deploy
     ```
     > 说明：在 `wrangler deploy` 前自动执行 D1 数据库迁移（幂等操作，首次会自动建表，后续无新迁移会自动跳过）。
   - **Root directory**：留空（项目根目录）

### 第 3 步：配置环境变量 `ADMIN_PASSWORD`

在创建页面展开 **Variables and Secrets**（或首次部署完成后进入 Worker → **Settings → Variables and Secrets**）：

- 点击 **Add**
- **Type**：选择 `Secret`
- **Variable name**：`ADMIN_PASSWORD`
- **Value**：设置一个强密码（用于登录页面「设置」、调用拍照识图及加密存储外部 API Key）

> 说明：`wrangler.jsonc` 中已经声明了 D1 (`DB`)、Workers AI (`AI`) 绑定和定时任务 (`crons`)，通过 GitHub 部署时会自动生效，无需在控制台重复手配。

### 第 4 步：点击部署并完成首次数据初始化

1. 点击 **Save and Deploy**，等待构建与部署完成（大约 1–2 分钟）。
2. 访问分配的 `https://6luck.<你的子域名>.workers.dev`（也可在 **Settings → Domains & Routes** 绑定自定义域名）。
3. 点击页面右上角 **「设置」**，输入你配置的 `ADMIN_PASSWORD` 登录。
4. 点击 **「初始化同步最近 100 期」**，拉取历史双色球开奖数据写入 D1。
5. （可选）如需更高精度的中文彩票识别，在「设置」中填入外部 OpenAI 兼容视觉 API 参数：
   - **通义千问 VL 示例**：
     - Base URL：`https://dashscope.aliyuncs.com/compatible-mode/v1`
     - Model：`qwen-vl-max` 或 `qwen-vl-plus`
   - **Gemini OpenAI 兼容端点示例**：
     - Base URL：`https://generativelanguage.googleapis.com/v1beta/openai`
     - Model：`gemini-2.5-flash`
   - **OpenAI 示例**：
     - Base URL：`https://api.openai.com/v1`
     - Model：`gpt-4o-mini`
   - 填入 API Key 保存后，可点击 **「测试已保存的连接」** 验证，并在上方选择「优先外部视觉 API」或「优先 Workers AI」。

以后只要向 GitHub `main` 分支推送代码，Cloudflare 就会自动拉取并重新部署。

---

## 三、本地开发与测试

```bash
# 1. 安装依赖
npm install

# 2. 创建本地环境变量文件（不会被 git 提交）
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars，修改 ADMIN_PASSWORD

# 3. 初始化本地模拟 D1 数据库表结构
npm run db:migrate:local

# 4. 启动本地开发服务（Vite + Cloudflare Workers 本地运行时）
npm run dev

# 5. 运行算奖引擎与 OCR 解析单元测试
npm test

# 6. 类型检查与生产构建
npm run typecheck
npm run build
```

---

## 四、使用说明与注意事项

### 1. 手动选号与快捷粘贴
- 支持 **单式**、**复式**（6–20 红球 + 1–16 蓝球）、**胆拖**（1–5 红胆 + 红拖 + 1–16 蓝球）和 **1–99 倍**。
- 点击「快捷文本粘贴」可一次导入多行号码，格式示例：
  ```text
  01 05 12 18 25 31 + 08
  02 06 11 19 24 30 33 + 04 12 x2
  ```

### 2. 拍照 / 上传图片查奖
- 需先在右上角「设置」中输入管理密码登录。
- 手机端点击上传框可直接调起相机拍照；前端会自动压缩超大照片后再上传识别。
- 识别完成后会自动把号码加入「待核对号码列表」（若识别出期号且库中存在对应期次，会自动切换期号）。**请务必核对识别出的数字与倍数后再点击算奖**。

### 3. 中奖与个税计算规则
- **奖级规则**：严格按照中国福利彩票双色球官方一至六等奖规则计算，复式与胆拖采用组合数学公式 `C(n, k)` 精确计算各奖级注数。
- **固定奖**：三等奖 3,000 元、四等奖 200 元、五等奖 10 元、六等奖 5 元。
- **浮动奖**：一等奖、二等奖读取 D1 中当期实际公布的单注奖金。
- **偶然所得税**：依据国家现行彩票个税规定，**单注中奖金额超过 10,000 元**的奖级按 20% 扣缴个税；单注未超过 10,000 元免税（按单注判断，不因多倍叠加扣税）。

---

## 五、API 概览

| 接口 | 方法 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| `/api/draws` | `GET` | 公开 | 分页查询历期开奖（支持 `?limit=30&offset=0` 或 `?issue=2026145`） |
| `/api/draws/latest` | `GET` | 公开 | 获取最新一期开奖 |
| `/api/check` | `POST` | 公开 | 提交 `{ issue, entries }` 计算中奖明细与税前/税后金额 |
| `/api/auth/status` | `GET` | 公开 | 查询管理密码配置与当前登录态 |
| `/api/auth/login` | `POST` | 公开 | 使用 `ADMIN_PASSWORD` 登录并签发 HttpOnly Cookie |
| `/api/auth/logout` | `POST` | 公开 | 退出管理登录 |
| `/api/ocr` | `POST` | 管理员 | 上传 `multipart/form-data` (`image`) 双引擎识别彩票 |
| `/api/settings` | `GET` / `PUT` | 管理员 | 读取/保存双引擎优先级与外部视觉 API 配置 |
| `/api/settings/test-external` | `POST` | 管理员 | 测试已保存的外部视觉 API 连通性 |
| `/api/sync` | `POST` | 管理员 | 手动同步最近 `count` 期开奖数据写入 D1 |
| `/api/draws/manual` | `POST` | 管理员 | 手动补录或修正单期开奖数据 |
