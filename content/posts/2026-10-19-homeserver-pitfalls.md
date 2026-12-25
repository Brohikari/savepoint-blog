---
title: "合盖不睡、硬盘休眠与定时备份：三个必须记下来的坑"
date: 2026-10-19
project: old-laptop-homeserver
kind: 教程
tags: [Linux, 家庭网络, 踩坑]
summary: "Debian 装好只是开始。合盖就休眠、机械盘反复唤醒、备份脚本静默失败，这三个坑各花了一个晚上。"
---

系统装好、Docker 装上之后，三个服务很快都跑起来了。真正的麻烦在「让它稳定地待在角落里」这件事上。

## 坑一：合盖就休眠

Debian 默认合盖进入休眠，服务直接断线。改 `/etc/systemd/logind.conf`：

```ini
[Login]
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleLidSwitchDocked=ignore
```

保存后重启 systemd-logind：

```bash
sudo systemctl restart systemd-logind
```

## 坑二：机械盘每 30 秒被唤醒一次

照片库在 1 TB 的机械盘上。Debian 默认的 APM 策略会让它频繁启停，既吵又伤盘。把硬盘的电源管理调到最高性能、让系统只做定期自检：

```bash
sudo hdparm -B 254 -S 0 /dev/sda
```

写进 `/etc/hdparm.conf` 才能在重启后保留：

```ini
/dev/sda {
    apm = 254
    spindown_time = 0
}
```

## 坑三：备份脚本「看起来成功了」

备份用的是 restic，通过 cron 每晚同步到移动硬盘。头两周我以为一切正常——直到想恢复一张照片，才发现脚本里的路径写错了，restic 每次都在备份一个空目录，退出码却是 0。

改法是两步：脚本里加 `set -euo pipefail`，并且每周随机挑一个文件做一次真正的恢复测试。

```bash
#!/usr/bin/env bash
set -euo pipefail
restic -r /mnt/backup/restic backup /srv/photos
restic -r /mnt/backup/restic check --read-data-subset=5%
```

> 备份没有「恢复测试」就不算备份。这句话以前只是听过，这次是真记住了。
