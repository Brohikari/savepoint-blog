# 存档点 · Savepoint

把做过的事，连同过程一起留下来的个人博客。

> **当前线上地址**：<https://savepoint.go.altare.global>（Altare App Hosting · Singapore · 0.5 GiB / 50% / 2 GiB，源码仓库 `Brohikari/savepoint-blog`）。推送到 `main` → GitHub Webhook → Altare 部署钩子 → 自动构建上线。站内编辑台在 `/admin`（需按「网页编辑台」一节配置两个环境变量后启用）。

每个项目占一页，固定放两样东西：**留存**（最后拿到手的成果：仓库、文档、表格、照片、一句结论）和**过程**（按时间排好的开发日志/复盘）。站点按 **Altare 永远免费（Always Free）** 套餐的额度设计：一个只读的静态站点服务器，所有页面在构建时生成，运行时零第三方依赖。

- 首页：开场 + **项目年表**（每个项目一条生命期横条，圆点是过程记录）+ 在做的项目 + 最近记录
- 项目页：状态 / 起止 / 历时 / 留存物清单 / 过程时间线
- 记录页：按项目、类型、标签筛选 + 即时搜索
- 文章页：目录、代码高亮与复制、上下篇、所属项目进度
- 标签页、关于页、站内搜索（`Ctrl/⌘ + K`）、深浅色切换、RSS、sitemap、404
- 全部内容都是仓库里的 Markdown；`npm run check` 做性能预算与死链自检
- **网页编辑台**（`/admin`，可选启用）：登录后在浏览器里新建 / 修改 / 删除记录与项目，保存即通过 GitHub API 提交并自动上线

> 当前内容：真实项目「ai搭建个人博客」（`content/projects/ai-da-jian-ge-ren-bo-ke.md`）和它的 4 篇过程记录（`content/posts/2026-12-25-01…03` 与 `2026-12-26-go-live.md`），记录的是这个站点自己从读套餐到搭建上线、配好自动部署的过程。想放演示页时，可以在 front matter 里写 `sample: true`，页面底部会显示「示例内容」提示。

---

## 快速开始

需要 Node.js 20+（Altare 默认提供 Node.js 24）。

```bash
npm install          # 或 pnpm install（仓库带 pnpm-lock.yaml 与 pnpm-workspace.yaml）
npm run dev          # 构建 + 启动 http://localhost:4321 + 监听内容变化自动重建
```

其他命令：

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 只构建到 `dist/`（约 0.5 秒） |
| `npm start` | 启动静态服务器，监听 `0.0.0.0:$PORT`（默认 4321） |
| `npm run preview` | `build` 后 `start` |
| `npm run check` | 构建并自检：性能预算、站内链接、内容体检 |
| `npm run new -- project "标题"` | 新建项目 Markdown（标题自动转拼音 slug） |
| `npm run new -- post "标题" --project <slug> --kind 日志 --tags a,b` | 新建过程记录 Markdown |

> 本机若 `node` 不在 PATH，可用完整路径调用，例如 `& "C:\…\node.exe" scripts/build.mjs`。

---

## 目录结构

```
content/
  projects/*.md      项目（留存）：front matter 写状态、起止、摘要、artifacts、outcome
  posts/*.md         过程记录：front matter 写日期、所属项目、类型（kind）、标签
  pages/*.md         独立页面（about.md → /about/）
public/              原样复制到 dist/：favicon.svg、media/（小图、图标）
src/
  styles/tokens.css  Astryx Neutral 设计令牌（未改动）
  styles/site.css    站点样式：品牌令牌覆盖 + 全部组件（原生 CSS，令牌级一致）
  styles/syntax.css  代码高亮（颜色全部引用令牌）
  templates/views.mjs 所有页面模板（纯字符串拼接）
  icons.mjs          内联 SVG 图标
  client.js          浏览器端增强：深浅色、搜索、筛选、代码复制、目录高亮
  theme-init.js      首帧前确定深浅色，避免闪烁
scripts/
  build.mjs          构建：校验 → 渲染 → 资源哈希 → brotli/gzip 预压缩 → feed/sitemap/search
  lib/content.mjs    读取并校验 Markdown、markdown-it/anchor/highlight.js 渲染
  dev.mjs            开发模式（构建 + 服务 + 监听重建）
  new.mjs            新建项目 / 记录的命令行
  check.mjs          自检（预算、死链、内容提醒）
admin/               网页编辑台前端（index.html、app.css、app.js；只在设置 ADMIN_PASSWORD 后由服务器提供）
admin-server.mjs     编辑台后端：登录会话、内容校验、GitHub Contents API 读写（只用 Node 内置模块）
server.mjs           运行时：静态服务器（/health、预压缩、ETag、缓存与安全响应头）+ /admin 与 /api/admin/* 路由入口
site.config.mjs      站名、作者、正式域名、导航、年表年份
Procfile             web: node server.mjs（Altare 启动命令）
```

---

## 写内容

### 项目 · `content/projects/<slug>.md`

```yaml
---
title: "项目名称"
status: "已完成"            # 进行中 / 已完成 / 搁置 / 归档（必填）
started: 2026-10-02         # 必填；「进行中」且不写 ended 时会一直画到今天
ended: 2026-10-19           # 结束或暂停的日期；非「进行中」不写则视为开始当天结束
summary: "一句话说明这个项目是什么。"   # 必填，显示在首页和项目列表
tags: [标签一, 标签二]
sample: false               # true 时页面底部显示「示例内容」提示
links:                      # 可选的站外/站内链接
  - label: "GitHub"
    url: "https://github.com/you/repo"
artifacts:                  # 留存物清单（可留空，但会提醒）
  - kind: repo              # repo | site | doc | file | image | data | note
    title: "源码仓库"
    path: "~/projects/xxx"                    # 本地路径或位置说明
    note: "一句话说明"
  - kind: doc
    title: "部署笔记"
    url: "https://example.com/notes"          # 有 url 会渲染成链接；/ 开头为站内
outcome: "一段结论，支持 **加粗**。最后拿到了什么。"
---

正文（Markdown）：项目说明、背景、取舍。会显示在项目页「留存」区。
```

- `slug` 即文件名（或 front matter 里的 `slug`），只允许小写字母、数字、连字符。
- 项目页的「历时」= `started` 到结束日期（含首尾）的天数。
- 首页年表的横条按 `started → 结束日期` 绘制；`进行中` 且未结束的项目一直画到当天。

### 过程记录 · `content/posts/<slug>.md`

```yaml
---
title: "这篇记录讲了什么"
date: 2026-10-19            # 必填
project: ai-da-jian-ge-ren-bo-ke   # 可选；关联后自动进入项目时间线与首页年表的圆点
kind: 教程                  # 日志 / 复盘 / 教程 / 灵感（不写默认「日志」）
tags: [标签一, 标签二]
summary: "可选；不写会自动取正文开头作为摘要"
updated: 2026-10-20         # 可选，「修订于」会显示在文章页
draft: false                # true 时构建跳过（加 --drafts 或 INCLUDE_DRAFTS=1 可预览）
---

正文。支持标题（自动生成锚点与右侧目录）、列表、表格、引用、代码块（构建时高亮）、图片。
```

- 文件名建议 `YYYY-MM-DD-slug.md`（`npm run new -- post` 会照做）。
- 站内链接直接写 `/projects/<slug>/`、`/log/<slug>/`、`/log/?tag=标签`。
- 图片：小图放 `public/media/` 用 `/media/xxx.svg` 引用；大图建议传 U3 后写完整 `https://` 地址。
- 外链会自动加 `target="_blank" rel="noopener noreferrer"`。
- 内容有任何校验错误（状态拼错、日期不合法、`project` 找不到、slug 重复），构建会直接失败并列出全部问题。

### 当前内容与下一个项目

- `content/projects/ai-da-jian-ge-ren-bo-ke.md`：项目「ai搭建个人博客」（进行中，2026-12-25 起）。
- `content/posts/2026-12-25-01-read-the-free-plan.md`（日志：读免费套餐）
- `content/posts/2026-12-25-02-static-first-build.md`（教程：静态生成与零依赖服务器）
- `content/posts/2026-12-25-03-retain-and-process.md`（灵感：留存与过程的内容模型）
- `content/posts/2026-12-26-go-live.md`（日志：上线日——规格调整、部署钩子 + GitHub Webhook 自动部署）

记录下一个项目：

```bash
npm run new -- project "项目名" --status 进行中 --tags 标签一,标签二
npm run new -- post "第一篇过程记录" --project <项目slug> --kind 日志 --tags 标签一
npm run dev    # 预览；改完 npm run check 再提交
```

站名、作者、正式域名、导航在 `site.config.mjs`；`content/pages/about.md` 是「关于」页。

---

## 网页编辑台（`/admin`）

在浏览器里直接改文章，不用换工具、不用连仓库。启用后打开 `https://savepoint.go.altare.global/admin`，输入管理密码即可。

### 怎么工作

- 编辑台是同一个 Node 进程里的几条路由（`admin-server.mjs`）：登录会话、内容列表、读取 / 保存 / 删除；前端是 `admin/` 里的静态页面（无框架）。
- **保存 = 提交到 GitHub**：服务器用 `GITHUB_TOKEN` 调 GitHub Contents API，把文件写到 `content/posts|projects|pages/` 下的 `main` 分支；提交触发仓库已有的 push Webhook → Altare 部署钩子 → 自动重新构建上线（约 20～40 秒）。
- 保存前服务器会校验内容（标题、日期格式、`kind` / `status` 取值、`draft`、关联项目是否存在等），校验不过不会提交；GitHub 上文件被别人改过会返回冲突提示（刷新后重试即可，不会覆盖）。
- 不改运行时形态：没有数据库，站点页面仍是纯静态。

### 启用（两个环境变量）

在 Altare 控制台 → 应用 `savepoint` → **部署 → 设置 → 环境变量** 添加并保存（保存会触发一次重新部署）：

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | 你自己定的管理密码（长一点） | **必填**。没有它 `/admin` 与 `/api/admin/*` 不启用，访问会得到 404 |
| `GITHUB_TOKEN` | GitHub **fine-grained PAT**（`github_pat_…`） | 读写仓库内容用。权限只要：Repository access 选 `Only select repositories` → `Brohikari/savepoint-blog`；Permissions → `Contents: Read and write`。没有它编辑台能登录、能看列表，但保存会提示未配置 |
| `ADMIN_SESSION_SECRET` | 任意随机串（可选） | 用来派生登录 Cookie 的签名密钥；不设则从密码派生。改密码或想强制所有人重新登录时换一个 |
| `GITHUB_REPO` / `GITHUB_BRANCH` | 默认 `Brohikari/savepoint-blog` / `main` | 可选，换仓库或分支时才需要 |

创建 fine-grained PAT：GitHub 右上角头像 → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token；Token name 随意、Expiration 选你习惯的期限、Resource owner 选自己、Repository access 选 `Only select repositories` → `Brohikari/savepoint-blog`，Permissions 里把 **Contents** 设为 `Read and write`，生成后复制 `github_pat_…` 填进 `GITHUB_TOKEN`。令牌只存在 Altare 的环境变量里（平台加密存储）与 GitHub 一侧，不进仓库、不进日志。

本地试用：在 PowerShell 里设好环境变量再 `npm run dev`，然后打开 `http://localhost:4321/admin`：

```powershell
$env:ADMIN_PASSWORD = "your-password"; $env:GITHUB_TOKEN = "github_pat_…"; npm run dev
```

### 能做什么

- **过程记录**：左侧列表（按日期倒序，草稿带「草稿」标记）；点开是表单——标题、日期、类型、所属项目、标签、摘要、修订日期、草稿勾选、正文（Markdown）。右上角可切到「源文件」直接改整个 `.md`（含 front matter），再切回表单。
- **新建记录**：点「＋ 新建记录」填表单保存；文件名自动生成 `日期-拼音 slug.md`（也可手填 slug）。
- **项目 / 页面**：列出 `content/projects/`、`content/pages/` 的文件，以源文件方式编辑（YAML 头部 + Markdown 正文）；项目页可「＋ 新建项目」（填 slug + 模板）。
- **删除**：需要确认，提交一次删除；仍可在 GitHub 历史里找回。
- 未保存就切换 / 关闭页面会提示；保存后提示本次提交的短 sha，约半分钟后刷新可见。

### 安全设计

- 会话：登录成功后下发 `HttpOnly`、`SameSite=Strict`、`Secure`（经 HTTPS 时）的签名 Cookie，有效期 7 天；签名密钥由 `ADMIN_PASSWORD`（+ 可选的 `ADMIN_SESSION_SECRET`）派生，改密码即失效。
- 登录：固定时间比较密码；同一 IP 连续失败 6 次锁定 10 分钟；错误统一提示「密码不对」。
- 跨站：写操作校验 `Origin` 与 `Host` 一致，Cookie 为 `SameSite=Strict`，没有 CORS 放行。
- 文件：只接受 `content/posts|projects|pages/<slug>.md` 形式的路径（`<slug>` 只允许小写字母、数字、连字符），请求体上限 256 KB、正文上限 200 KB。
- 响应头：沿用全站的 CSP（`script-src 'self'`，无内联脚本）、`nosniff`、`X-Frame-Options: DENY` 等，并给编辑台页面加上 `X-Robots-Tag: noindex`；公开页面与导航里没有指向 `/admin` 的链接。
- 令牌权限最小化：fine-grained PAT 只给单个仓库的 Contents 读写；怀疑泄露时到 GitHub 撤销并换新即可（Altare 环境变量里同步更新）。

### 已知边界

- 保存后要等一次自动部署（约 20～40 秒）线上才可见；没有实时预览。
- 项目的 `links` / `artifacts` 在源文件里手动编辑（没有单独的表单控件）。
- 编辑台依赖 `GITHUB_TOKEN` 的 API 配额（登录后每小时 5000 次，列表一次会读取各文件的 front matter，正常使用绰绰有余）。
- 生成新记录的 slug 时按需 `import('pinyin-pro')`（约几十毫秒），其余只用 Node 内置模块。

---

## 免费额度怎么变成了设计约束

额度抄自 **Altare 控制台 → 计费 → 订阅（计划与订阅）** 的「永久免费」列与当月用量表（读取于 2026-12-25；该团队无订阅、bolts 余额 100、本月支出 US$0.00）。

> 口径说明：`docs.altare.gg/platform/resources` 文档页写的 Always Free 资源池是 6 GB 内存 / 150% CPU / 10 GB 磁盘 / 4 个应用槽位，与控制台当前显示的 4 GiB / 125% / 15 GiB / 1 个应用不一致。**以控制台为准**，设计按更紧的那组来做。

| 免费额度 | 对博客的影响 | 这里的具体做法 |
| --- | --- | --- |
| 应用名额 **1 个**、额外端口需付费 | 只能有一个应用、一个对外入口 | 不做前后端分离、不单独起 CMS；整站一个 Node 进程监听 `$PORT` |
| 内存 **4 GiB** · CPU **125%** | 跑得动 Node，但别在请求里干重活 | 全部页面构建时预渲染；运行时只做文件流（`server.mjs` 只 import `node:http/fs/path`），常驻内存几十 MB 量级 |
| 空闲时 **自动休眠** | 没人看时不耗资源；下一位访客要等冷启动 | 启动零初始化：不连库、不建索引、不加载框架、不读配置外的文件；`theme-init` 与 `client.js` 极小；HTML 不依赖任何运行时模板 |
| 应用磁盘 **15 GiB** | 代码与静态产物随便放，照片别放 | 整个 `dist/` 预压缩后约 **85 KB**；媒体约定放 U3（10 GB、无出口流量费），Markdown 里用外链；`public/media` 只放小 SVG |
| 快照 **3 个/团队** · 日志 **3 天** | 不能当备份；出问题要趁早看日志 | 真正的留存是 git 仓库里的 `content/**/*.md`；`dist/` 随时可重建。部署前跑 `npm run check`，把问题拦在本地 |
| U3 **10 GB** / 5 桶 · **10 个访问密钥** | 大量图片、附件、原始素材的落脚点 | 当前不使用；需要时把图片上传 U3，front matter 里直接写 URL（CSP `img-src` 已允许 `https:`） |
| KV **1 GB** · 300 万读 / 30 万写每月 | 适合计数、留言这类小状态 | 当前不使用。只读博客不需要数据库；要加浏览计数再开（见下方「可选扩展」） |
| Postgres **1 个**（256 MB / 1 GB）· MySQL **1 个** · Valkey **1 个**（64 MB） | 有，但很小，而且要额外维护 | 不启用。没有数据库，也就没有连接数、休眠重连、迁移这些事 |
| 边缘函数 10 个 · 300 万请求/月 · 每次 50 ms CPU | 可做轻量动态接口 | 不用 |
| Cron 5 个 · 最短 5 分钟 | 适合低频定时任务 | 不用。文章草稿靠 `draft: true` 控制，不做定时发布 |
| DNS 区域 5 个 · 应用最多 5 个域名 · 默认 `*.go.altare.global` HTTPS 地址 · 自动证书 | 域名够用且免费 | 部署后把 `site.config.mjs` 的 `url` 改成正式地址即可 |
| App Hosting：每应用 8 进程 / 20 命令任务 / 10 Deploy hook / 200 个变量（32 KB）· 预览最长 7 天 · **静态文件在边缘缓存到下次部署** | 构建与发布习惯 | 只跑 1 个进程；资源文件名带内容哈希 → 配合 `Cache-Control: immutable` 与平台边缘缓存，直到下次部署都不用回源 |
| 健康检查（90 秒内无服务器错误即上线） | 需要探活路径 | `GET /health` 返回 `200 {"status":"ok",...}` |

一句话：**能在构建时做完的，绝不留到访问时做；服务器随时可以从零重建。**

---

## 性能预算（`npm run check` 实测）

预算写死在 `scripts/check.mjs`，超标或有死链就返回非零退出码。当前构建（1 个项目、4 篇记录、5 件留存物、11 个 HTML）：

| 资源（首页加载） | 原始 | gzip | brotli | 预算（传输） |
| --- | --- | --- | --- | --- |
| `index.html` | 16.9 KB | 4.7 KB | **3.7 KB** | 12 KB |
| `site.<hash>.css`（Neutral 令牌 + 站点样式 + 代码高亮） | 63.0 KB | 10.7 KB | **9.4 KB** | 12 KB |
| `theme-init.<hash>.js` + `client.<hash>.js` | 14.3 KB | 4.5 KB | **3.7 KB** | 6 KB |
| `fraunces.<hash>.woff2`（拉丁子集，可变字重） | 35.6 KB | — | **35.6 KB** | 40 KB |
| **首页首屏合计** | **129.9 KB** | — | **≈ 52.3 KB** | 96 KB |

- 最大的 HTML 页面 brotli 后 4.2 KB（`/log/2026-12-26-go-live/`），全部 11 个页面中位 3.2 KB。
- `search.json` brotli 后 2.5 KB，只在第一次打开搜索框时加载。
- `dist/` 共 21 个文件（另有对应的 `.br`/`.gz`），原始约 269 KB，预压缩合计约 92 KB。
- 构建约 0.4 秒；运行时没有外部请求（字体、样式、脚本、图标全部同源自托管，不依赖 Google Fonts/CDN，国内网络同样可用）。

其他取舍：

- **零框架**：没有客户端框架与运行时模板；`client.js` 是一个约 14 KB 的 IIFE，只用浏览器原生能力（`<dialog>`、`fetch`、`localStorage`、`requestAnimationFrame`）。
- **字体**：标题用 Fraunces（拉丁/数字）+ 系统宋体（Noto Serif SC / 思源宋体 / 宋体）；正文是系统黑体栈。只自托管 1 个 35.6 KB 的拉丁子集，不加载动辄数 MB 的中文字体。
- **渐进增强**：没有 JS 时，导航、列表、筛选器里的全部内容、深浅色（跟随系统 `light-dark()`）都可用；搜索按钮退化为去记录页的链接。
- **安全响应头**：CSP（`script-src 'self'`，无内联脚本）、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy`、`Permissions-Policy`。路径穿越返回 400/404，非 GET/HEAD 返回 405。

---

## 部署到 Altare

### 当前线上部署（2026-12-26）

| 项 | 值 |
| --- | --- |
| 应用 | `savepoint`（Altare App Hosting，接入方式：粘贴公开仓库地址） |
| 地址 | <https://savepoint.go.altare.global>（默认 HTTPS 域名，自动证书；与 `site.config.mjs` 的 `url` 一致） |
| 仓库 / 分支 | `Brobikari/savepoint-blog` · `main`（公开） |
| 区域 / 运行时 | Singapore · Node.js 24 |
| 规格 | **0.5 GiB 内存 · 50% CPU · 2 GiB 磁盘**（满配 4 GiB / 125% / 15 GiB 在创建时被拒：「该区域目前没有足够空间容纳此规模的应用」；实测常驻内存约 0.04 GiB、CPU 不到 1%） |
| 构建 / 启动 | 安装 `npm install --no-audit --no-fund` · 构建 `npm run build` · 启动 `npm start` |
| 健康检查路径 | `/health`（部署 → 设置） |
| 自动部署 | Altare 部署钩子 `github-push`（分支 `main`）← GitHub 仓库 Webhook（`push` 事件，`application/json`）——`git push` 后自动构建上线 |
| 手动部署 | 控制台应用页「部署 → 部署最新版本」（或部署历史里回滚到任意一次提交） |

说明：

- 用「粘贴公开仓库地址」接入时没有安装 GitHub App，GitHub 的 push 不会直接通知 Altare（部署页会写 *Pushes are ignored; deploy by hand*），所以用 **部署钩子 + GitHub Webhook** 把两者接起来。部署钩子的 URL 含密钥，只保存在 Altare 控制台与 GitHub Webhook 配置里，不写进仓库。
- GitHub Webhook 的投递记录可能显示「超时」：Altare 的部署钩子要等构建完成才回应，超过了 GitHub 的等待时间；部署实际已被触发（可用 `/health` 的 `uptime` 是否归零、以及线上是否出现新内容来确认）。
- 控制台里可能出现黄色提示「GitHub 账号已断开连接……公开仓库仍可部署；如需部署私有仓库，请在团队 → 设置中重新连接该账户」：只影响私有仓库，本站不受影响。

### 方式 A：控制台从零创建

1. 把本仓库推到 GitHub（`git init` → 首次提交 → push）。
2. 打开 `console.altare.gg` → **应用 → New app → GitHub repository**。公开仓库可以直接粘贴地址（不安装 GitHub App，后续不会自动收到 push，需按下文配部署钩子）；私有仓库需先 **Connect GitHub** 安装 Altare 的 GitHub App。
3. 核对 **Build and run**：运行时应被识别为 Node.js；手动设为运行时 Node.js 24，命令：
   - Install：`npm install --no-audit --no-fund`
   - Build：`npm run build`
   - Start：`npm start`（与 `Procfile` 的 `web: node server.mjs` 一致）
4. 选择区域。若用默认满配（4 GiB / 125% / 15 GiB）提示区域容量不足，把内存 / CPU / 磁盘调小（本站 0.5 GiB / 50% / 2 GiB 即可）再创建。
5. 在 **部署 → 设置** 把健康检查路径设为 `/health`，保存。
6. 创建应用，等待首次部署完成。地址形如 `https://<应用名>.go.altare.global`。
7. 打开地址确认首页、`/projects/`、`/log/`、`/health` 正常；把 `site.config.mjs` 的 `url` 改成正式地址再部署一次（让 canonical、RSS、sitemap 使用正确域名）。
8. 配置推送自动部署（二选一）：
   - **Connect GitHub**：在 Altare 部署设置附近连接 GitHub App，之后 push 自动部署；
   - **部署钩子 + Webhook**：Altare「部署 → 部署钩子 → 新建钩子」（名称任意，分支 `main`）→ 复制生成的 URL → GitHub 仓库 `Settings → Webhooks → Add webhook`，Payload URL 填该 URL、Content type 选 `application/json`、事件选 *Just the push event* → 保存。

构建失败不会影响正在运行的旧版本，也可以在部署历史里回滚到任意一次提交。

### 方式 B：altr CLI

```bash
curl -fsSL https://altare.gg/install.sh | sh
altr login
# 在仓库目录内（app 已在控制台创建过）
altr deploy
altr logs <app> --since 1h --grep error
```

`altr deploy` 部署的是 GitHub 上最新提交，先 push 再部署。

### 自定义域名

- 应用 → Network 添加域名，或 `altr domains add <app> blog.example.com`；按控制台提示给域名加 CNAME（记录指向控制台给出的地址），证书由 Altare 自动签发。免费套餐含 5 个 DNS 区域，每个应用最多 5 个域名。
- 绑定后把 `site.config.mjs` 的 `url` 改为 `https://blog.example.com` 并重新部署。

### 部署后自检

```bash
curl -sI -H "Accept-Encoding: br" https://<你的地址>/assets/site.<hash>.css   # 应看到 content-encoding: br 与 immutable
curl -s https://<你的地址>/health                                             # {"status":"ok",...}
curl -s https://<你的地址>/feed.xml | head -c 300                             # RSS 正常
```

排查顺序：Deployments 构建日志 → 应用日志（免费套餐保留 3 天）→ 本地 `npm run check`。若部署平台把 `NODE_ENV` 设为 `production` 并跳过 devDependencies，请确认 `markdown-it` 等构建依赖仍在 `dependencies` 中（本仓库已把它们全部放在 `dependencies`，运行时并不 import 它们）。

---

## 免费套餐下的运维建议

- **内容即备份**：`content/` 在 git 里，远端仓库就是最可靠的「留存」。服务器磁盘与快照都只是缓存。
- **快照**：免费团队只有 3 个快照槽位；重大改动（换主题、改数据结构）前手动打一个即可。自动每日快照 1.67 bolts/天，余额 100 bolts 够用但没必要天天开。
- **日志只留 3 天**：不要指望上线后回头查一周前的报错；本地先 `npm run check`。
- **休眠与冷启动**：站点按「随时会被休眠、随时会从零启动」设计。以后若要加常驻后台任务，请重新评估（免费套餐 Cron 最短 5 分钟，且休眠期间不保证运行）。
- **不要把上传的东西写进应用磁盘**：应用磁盘 15 GiB 很宽裕，但重新部署/重建时只有仓库内容会被保留；用户素材请放 U3。

### 可选扩展（当前未启用，按需再加）

| 想加什么 | 用哪项免费额度 | 思路 |
| --- | --- | --- |
| 文章浏览计数 | KV（1 GB、30 万写/月、300 万读/月） | `server.mjs` 里给 `/api/views/:slug` 做 `INCR view:<slug>`，文章页异步取数；写请求很少，额度绰绰有余 |
| 留言 / 友链 | Postgres（1 个、256 MB）或 KV | `server.mjs` 加两个路由读写；注意休眠后首次查询要重连；加简单的频率限制与字段长度限制 |
| 图片与附件 | U3（10 GB、5 桶、无出口流量费） | 图片上传到 U3 公开桶，front matter 或 Markdown 里直接写完整 HTTPS 地址；`public/media/` 只留矢量小图 |
| 定时发布 / 定时重建 | Cron（5 个、最短 5 分钟）调用 Deploy hook（每应用 10 个） | 把 `draft: true` 的草稿到点触发一次部署；更简单的做法是发布时手动删掉 `draft` |

如果新增了服务端路由，保持 `server.mjs` 的轻量原则：按需 `import()` 依赖、给慢操作设超时、任何情况下 `/health` 都要立刻返回 200。

---

## 自定义外观

- 配色与字体在 `src/styles/site.css` 顶部的 `:root`（`--sp-paper` 纸色、`--sp-ink` 墨色、`--sp-seal` 印泥朱、`--sp-jade` 铜绿、`--sp-ochre` 赭石、`--sp-azure` 靛蓝；全部用 `light-dark()` 同时定义明暗两套）。
- 基础令牌来自 `src/styles/tokens.css`（Astryx Neutral 令牌，未改动）。本项目不是 React，因此没有使用 `@astryxdesign/*` 组件包，只做**令牌级一致** + 按 Astryx 的交互规则（焦点环、hover 守卫、减少动效、对比度）用原生 CSS 实现组件。
- 站名、副标题、作者、导航、年表年份：`site.config.mjs`。
- 首页年表显示哪一年由 `chartYear` 决定；跨年之后改这一项（或删掉让它自动取构建年份）。

---

## 常见问题

- **构建报「内容校验失败」**：按列出的文件与字段修正 front matter（状态/类型必须是约定值，日期 `YYYY-MM-DD`，`project` 必须存在对应项目文件）。
- **`npm run new` 生成的 slug 太长或重复**：用 `--slug my-slug` 手动指定；重复时工具会自动追加 `-2`。
- **Windows 路径过长导致安装失败（用 pnpm 时）**：仓库的 `pnpm-workspace.yaml` 已设置 `nodeLinker: hoisted` 扁平化 `node_modules`；仍失败时把项目放到更短的路径下。Altare 构建用的是 npm，不受影响（`.npmrc` 已移除，部署日志里不再有未知配置告警）。
- **端口被占用**：`PORT=4400 npm start`（PowerShell：`$env:PORT=4400; npm start`）。
- **改了 `server.mjs` / `site.config.mjs` 没生效**：`npm run dev` 只监听 `content/`、`src/`、`public/`，改服务端或配置后重启它。

## 依赖

运行时零依赖（只用 Node 内置模块）。构建期依赖：`markdown-it`、`markdown-it-anchor`、`highlight.js`、`gray-matter`、`pinyin-pro`、`@fontsource-variable/fraunces`（只取一个 woff2 文件，已复制到 `src/assets/fonts/`）。
