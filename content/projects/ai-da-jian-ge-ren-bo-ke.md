---
title: "ai搭建个人博客"
status: "进行中"
started: 2026-12-25
summary: "和 AI 一起，用 Altare 的永久免费套餐从零搭一个收录项目「留存」与「过程」的个人博客。"
tags: [AI, 站点, 静态生成, Node.js, Altare]
links:
  - label: "Altare 控制台账单"
    url: "https://console.altare.gg/billing/overview"
artifacts:
  - kind: site
    title: "线上站点"
    url: "https://savepoint.go.altare.global"
    note: "Altare App Hosting · Singapore · Node.js 24 · 0.5 GiB / 50% / 2 GiB；git push 后经 Webhook → 部署钩子自动上线。"
  - kind: repo
    title: "站点源码"
    path: "package.json · server.mjs · scripts/ · src/"
    note: "Node 24 静态生成 + 零依赖静态服务器；运行时只用 Node 内置模块。"
  - kind: doc
    title: "免费额度 → 设计决策对照表"
    path: "README.md ·「免费额度怎么变成了设计约束」"
    note: "把每一条免费额度对应到站点的具体做法，以及部署到 Altare 的步骤。"
  - kind: data
    title: "性能预算与自检输出"
    path: "npm run check"
    note: "首页 HTML、样式、脚本、字体和搜索索引的压缩后上限，超了就让自检失败。"
  - kind: site
    title: "关于页 · 免费额度表"
    url: "/about/"
    note: "站内公开的一页说明：每条免费额度在站点里怎么用。"
outcome: "站点在 Altare **永久免费**的约束内运行：1 个应用、4 GiB 内存、125% CPU、15 GiB 磁盘。所有页面在构建时生成，运行时只做一件事——把已经预压缩好的静态文件发出去。"
---

这是「存档点」博客的第一个项目：**和 AI 一起，从零把这个站点搭出来**——先读免费套餐，再让每一条限制变成设计里的一个决定，最后写代码、自检、上线。

- **留存**：一套可以反复用的静态博客生成器（构建脚本 + 零依赖静态服务器 + 自检脚本）、一份性能预算、一份写清取舍的 README。
- **过程**：下面三篇记录，依次是读免费套餐、静态生成与服务器、留存与过程的内容模型。
