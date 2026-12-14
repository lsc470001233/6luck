# 04 · SOP 运维与部署手册

本文档规范 **6luck** 的首次部署、上线初始化、日常配置、故障排查与迭代发布标准操作流程（Standard Operating Procedure）。

- **最后更新**：2026-12-13

---

## SOP-01：GitHub 建库与首次 Cloudflare 自动部署

### 1. 创建 D1 数据库
1. 登录 Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create**。
2. 名称填 `sixluck-db`，区域选 Asia Pacific（或就近区域）。
3. 复制生成的 **Database ID**（UUID），填入仓库根目录 `wrangler.jsonc` 的 `d1_databases[0].database_id`。
   > `database_id` 只是资源编号，不是密钥，提交到 GitHub 不会造成安全风险；若介意暴露可将 GitHub 仓库设为 Private（Cloudflare 免费支持私有仓库）。

### 2. 推送代码到 GitHub
```bash
cd /www/wwwroot/6luck
git init -b main
git add .
git commit -m "feat: initial 6luck ssq checker"
git remote add origin https://github.com/<你的用户名>/6luck.git
git push -u origin main
```

### 3. 在 Cloudflare Workers 导入 GitHub 仓库
1. 进入 **Compute (Workers) → Workers & Pages → Create → Import a repository**，选择 `6luck`。
2. 填写构建与部署命令：
   - **Project name**：`6luck`
   - **Build command**：`npm run build`
   - **Deploy command**：`npx wrangler d1 migrations apply sixluck-db --remote && npx wrangler deploy`
3. 点击 **Save and Deploy** 完成首次构建部署。

### 4. 配置运行时管理密码 `ADMIN_PASSWORD`（关键避坑！）
> **注意**：务必区分 Cloudflare 后台里的两个「变量和机密」区块：
> - ❌ **不要**加在「构建（Build）」区块下（那里的变量仅在 `npm run build` 打包阶段生效，Worker 运行时读不到！）。
> - ✅ **必须**加在 Worker **设置（Settings）→ 运行时「变量和机密（Variables and Secrets）」** 独立区块中。

操作步骤：
1. 进入 Worker `6luck` → **设置** → 找到运行时「变量和机密」区块 → 点 **添加**。
2. 类型选 **密钥（Secret）**，名称填 `ADMIN_PASSWORD`，填入强密码，点击保存/部署。
3. 保存后立即生效，无需重新触发 GitHub 构建。

---

## SOP-02：上线后首次初始化与数据源配置

1. 访问 Worker 域名，点击右上角 **「设置」**，输入 `ADMIN_PASSWORD` 登录。
2. 切换到 **「开奖数据源与拉取时间」** 标签页：
   - **数据源优先级**：Cloudflare Workers 海外节点访问福彩官网可能触发 403，推荐选择 **「优先 500 彩票网 → 失败回退福彩官网」**（如自建了国内反代，可填在自定义 JSON 接口或福彩官网地址栏中）。
   - **定时拉取计划**：确认勾选「启用自动拉取」，默认周二/四/日北京时间 `21:30`、`22:00`、`22:30`，按需增删时间点。
   - 点击底部 **「保存全部配置」**。
3. 点击 **「初始化同步最近 100 期」**，看到绿色成功提示后关闭弹窗，刷新即可看到最新开奖公告与历史期号下拉列表。

---

## SOP-03：外部视觉 API（OCR）接入与验收

默认情况下拍照识图直接调用 Cloudflare Workers AI。如需更高中文彩票识别准确率：
1. 进入 **「设置 → 识图（OCR）双引擎」**。
2. 填写外部 OpenAI 兼容 API 参数（任选其一）：
   - **通义千问 VL**：Base URL `https://dashscope.aliyuncs.com/compatible-mode/v1`，Model `qwen-vl-max` 或 `qwen-vl-plus`
   - **Gemini（OpenAI 兼容端点）**：Base URL `https://generativelanguage.googleapis.com/v1beta/openai`，Model `gemini-2.5-flash`
   - **OpenAI**：Base URL `https://api.openai.com/v1`，Model `gpt-4o-mini`
3. 填入 API Key，将引擎优先级切换为 **「优先外部视觉 API（失败自动回退 Workers AI）」**，点击 **「保存全部配置」**。
4. 点击 **「测试已保存的连接」**，确认提示连接成功。
5. 上传一张双色球实拍图验收：确认识别出的期号、红蓝球、倍数正确回填到待核对列表，并人工核对无误后算奖。

---

## SOP-04：常见故障排查清单

| 现象 | 常见原因 | 处理步骤 |
| --- | --- | --- |
| 打开设置提示「尚未配置服务端管理密码」 | `ADMIN_PASSWORD` 被误加在「构建」变量中，或名称拼写错误 | 按 SOP-01 第 4 步，将 `ADMIN_PASSWORD` 添加到 **运行时**「变量和机密」并保存 |
| 同步报错 `cwl HTTP 403` | 福彩官网 CDN 拦截 Cloudflare 海外出口 IP | 将数据源优先级切换为 `优先 500 彩票网`，或配置国内反代 URL |
| 修改了 `ADMIN_PASSWORD` 后外部 API Key 无法解密 | D1 中的 `external_api_key_enc` 是用旧密码派生的密钥加密的 | 用新密码登录后，在「设置 → 识图双引擎」重新填写一次外部 API Key 并保存 |
| `git push` 提示 `rejected (fetch first)` | 远端 GitHub 有网页端直接编辑产生的提交（如修改 `wrangler.jsonc`） | 执行 `git pull --rebase --autostash origin main && git push`；若确定以本地为准，确认本地 `database_id` 正确后用 `git push --force origin main` |
| 某期开奖全数据源均拉取失败 | 上游全部临时故障 | 管理员可通过 `POST /api/draws/manual` 手动补录当期开奖号和奖金 |
| Workers AI 识图报错 `5016: submit 'agree'` | Meta Llama 视觉模型首次使用需同意官方开源协议 | 登录管理后台，进入 **设置 → 识图（OCR）双引擎**，点击 **「一键同意 Meta 模型协议」** 一次即可永久生效 |

---

## SOP-05：日常代码变更与发布流程

每次需求变更或 Bug 修复必须按以下顺序执行：

1. **代码与迁移开发**：
   - 如涉及表结构变化，在 `migrations/` 新增递增编号的 SQL 文件（禁止修改已发布的旧迁移文件）。
2. **本地三项必检**：
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
3. **同步更新文档**：
   - 按 `docs/README.md` 规范更新受影响的计划书 / 工程文档 / 设计文档 / SOP 手册。
   - 在 `docs/05-开发日志.md` 顶部追加本次变更的开发日志。
4. **提交并推送**：
   ```bash
   git add .
   git commit -m "<type>: <简明变更说明>"
   git push
   ```
5. **上线验收**：在 Cloudflare Dashboard 确认本次 GitHub 构建与 D1 迁移成功，并在生产网址抽检变更功能。

---

## SOP-06：自定义域名绑定与 Google AdSense 启用流程

本项目已内置 `public/ads.txt`、隐私政策/免责声明弹窗及 `AdSlot` 响应式广告位组件。当准备好接入 Google AdSense 时按以下步骤启用：

1. **绑定自定义域名**：
   - 在 Cloudflare Dashboard → Worker `6luck` → **设置 → 域和路由 → 添加自定义域**，绑定你的顶级域名（例如 `6luck.example.com`）。
2. **填写 `public/ads.txt`**：
   - 取消 `public/ads.txt` 中的注释，填入 Google AdSense 分配的真实发布商 ID：
     ```text
     google.com, pub-你的真实ID, DIRECT, f08c47fec0942fa0
     ```
3. **配置构建环境变量**（注意：这次是**前端 Vite 构建变量**，应填在 Cloudflare **构建（Build）→ 变量和机密** 中！）：
   - `VITE_ADSENSE_CLIENT`：`ca-pub-你的真实ID`
   - `VITE_ADSENSE_SLOT_MAIN`：你在 AdSense 后台创建的响应式广告单元 Slot ID
4. **推送并验证**：
   - 推送 `public/ads.txt` 变更触发重新构建；访问 `https://你的域名/ads.txt` 确认可正常访问，且页面查奖区下方开始正常加载广告。
