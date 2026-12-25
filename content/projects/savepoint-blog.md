---
title: "存档点博客"
status: "进行中"
started: 2026-12-24
summary: "用 Altare 的永久免费套餐搭一个收录项目「留存」与「过程」的个人博客。"
tags: [站点, 静态生成, Node.js, Altare]
links:
  - label: "Altare 控制台账单"
    url: "https://console.altare.gg/billing/overview"
artifacts:
  - kind: repo
    title: "站点源码"
    path: "package.json · server.mjs · scripts/ · src/"
    note: "Node 24 静态生成 + 零依赖静态服务器；运行时只用 Node 内置模块。"
  - kind: doc
    title: "免费额度 → 设计决策对照表"
    path: "README.md ·「免费额度怎么变成了设计约束」"
    note: "把每一条免费额度对应到站点的具体做法。"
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

这个博客本身就是第一个「项目」：先看清免费套餐到底给了什么、限制了什么，再让每一条限制变成设计里的一个决定。

- **留存**：一套可以反复用的静态博客生成器、一份性能预算、一份部署说明。
- **过程**：把读套餐、定方案、搭建和自检的经过写成了下面几篇记录。
