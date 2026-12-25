---
title: "旧笔记本改家庭服务器"
status: "已完成"
started: 2026-10-02
ended: 2026-10-19
summary: "把一台吃灰的 2016 款笔记本装上 Debian，改成家里相册、下载和小服务的落脚点。"
tags: [折腾, Linux, 硬件, 家庭网络]
sample: true
artifacts:
  - kind: doc
    title: "部署笔记"
    path: "笔记/旧笔记本家庭服务器.md"
    note: "从装系统到三个服务全部跑起来的完整步骤。"
  - kind: repo
    title: "docker-compose 配置"
    path: "~/homeserver/docker-compose.yml"
    note: "Immich（相册）、qBittorrent（下载）、Home Assistant（智能家居）。"
  - kind: data
    title: "功耗实测"
    path: "功耗记录.csv"
    note: "待机 7.8 W，满载 34 W；按居民电价算，一年不到 30 元。"
outcome: "笔记本现在合着盖靠在鞋柜侧面，7×24 跑了三个月没掉线。**一个月电费不到 3 块钱**，比想象中安静，也比买一台新 NAS 省心。"
---

家里的照片一直散在几块旧移动硬盘里，想找点什么要翻半天。新的 NAS 动辄两三千，于是盯上了柜子里那台 2016 年买的笔记本：i5、8 GB 内存、128 GB SSD 加一块 1 TB 机械盘，除了电池不太行，哪儿都够用。

拆屏幕太麻烦，就干脆合盖立着放，外接电源。系统选了 Debian 12，不装桌面。
