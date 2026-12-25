---
title: "静态生成，再加一个很笨的服务器"
date: 2026-12-25
project: ai-da-jian-ge-ren-bo-ke
kind: 教程
tags: [Node.js, 静态生成, 性能]
summary: "整站只有两条命令：build 把 Markdown 预渲染成带哈希、带预压缩的静态文件；server 只负责把它们发出去。"
---

方案定下来之后，实现刻意做得很小：没有前端框架、没有运行时模板、没有数据库。整站只有两条命令。

## 构建：`node scripts/build.mjs`

构建脚本做的事很朴素：

1. 读 `content/` 里的 Markdown，校验 front matter（状态、日期、关联的项目是否存在）；
2. 用 markdown-it 渲染正文、生成标题锚点与目录，highlight.js 在构建时做代码高亮；
3. 把所有页面渲染成 `dist/**/index.html`；
4. 给样式、脚本、字体加上内容哈希写进 `/assets/`，并顺手生成 `.gz` 和 `.br`；
5. 生成 `feed.xml`、`sitemap.xml`、`search.json`、`robots.txt`。

![存档点的构建与运行流程：content → build.mjs → dist → server.mjs，全部运行在一个很小的免费应用里](/media/pipeline.svg)

## 运行：`node server.mjs`

服务器只用了 Node 内置的 `http`、`fs`、`path`：

- 监听 `0.0.0.0:$PORT`（Altare 的要求），提供 `/health` 给健康检查；
- 只接受 `GET` / `HEAD`；按 `Accept-Encoding` 优先发 `.br`，其次 `.gz`；
- 带哈希的资源用 `Cache-Control: immutable`；HTML 用 `no-cache` + `ETag`，命中就回 `304`；
- CSP、`nosniff`、`X-Frame-Options` 等安全响应头在每个响应上统一加上；
- 其余一律返回预渲染的 404 页面。

## 自检：`npm run check`

性能预算写死在 `scripts/check.mjs` 里，超了就返回失败退出码。下面是首次上线前（2026-12-25，1 个项目、3 篇记录）的实测，以首页为例（单位 KB，传输体积按 brotli 计；字体本身是 woff2，按原大小计）：

| 资源 | 原始 | 传输 | 预算 |
| --- | --- | --- | --- |
| `index.html` | 15.1 | 3.4 | 12 |
| 样式表（令牌 + 站点样式 + 代码高亮） | 63.0 | 9.4 | 12 |
| 脚本（深浅色、搜索、筛选） | 14.3 | 3.7 | 6 |
| Fraunces 展示字体（woff2） | 35.6 | 35.6 | 40 |
| **首屏合计** | **128.1** | **约 52** | 96 |

搜索索引 `search.json` 另有约 2.0 KB（打开搜索框时才加载），整个 `dist/` 预压缩后约 85 KB。一次构建不到半秒。内容增加后这些数字只会缓慢上涨，具体以每次 `npm run check` 的输出和 README 为准。

> 前端框架当然也能做这些事。但在这里，「不做」本身就是设计的一部分：运行时越小，休眠后的冷启动越快，出问题时需要排查的东西也越少。
