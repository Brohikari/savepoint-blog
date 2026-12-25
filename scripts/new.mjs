// 新建内容的小工具：
//   npm run new -- project "阳台番茄 2026" [--status 进行中] [--tags 种植,生活] [--started 2026-03-08] [--slug xxx]
//   npm run new -- post "第一朵花开了" [--project balcony-tomatoes] [--kind 日志] [--tags 种植] [--date 2026-05-20]
// 标题会自动转成拼音 slug；已有同名文件时自动追加序号。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinyin } from 'pinyin-pro';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else {
        flags[key] = next;
        i += 1;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

const pad = (n) => String(n).padStart(2, '0');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function slugify(text) {
  const py = pinyin(String(text), { toneType: 'none', type: 'array', nonZh: 'consecutive' });
  const base = py
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return base || 'untitled';
}

function uniqueFile(dir, slug) {
  let candidate = slug;
  let n = 2;
  while (fs.existsSync(path.join(dir, `${candidate}.md`))) {
    candidate = `${slug}-${n}`;
    n += 1;
  }
  return candidate;
}

const yamlStr = (s) => JSON.stringify(String(s));
const yamlList = (s) =>
  s
    ? `[${String(s)
        .split(/[,，]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .join(', ')}]`
    : '[]';

function usage() {
  console.log(`用法：
  npm run new -- project "项目标题" [--status 进行中|已完成|搁置|归档] [--tags a,b] [--started YYYY-MM-DD] [--slug xxx]
  npm run new -- post "记录标题"    [--project 项目slug] [--kind 日志|复盘|教程|灵感] [--tags a,b] [--date YYYY-MM-DD] [--slug xxx]`);
}

const { positional, flags } = parseArgs(process.argv.slice(2));
const [type, ...titleParts] = positional;
const title = titleParts.join(' ').trim();

if (!type || !title || !['project', 'post'].includes(type)) {
  usage();
  process.exit(1);
}

if (type === 'project') {
  const dir = path.join(ROOT, 'content', 'projects');
  fs.mkdirSync(dir, { recursive: true });
  const slug = flags.slug ? String(flags.slug) : uniqueFile(dir, slugify(title));
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    console.error(`✗ slug「${slug}」只能用小写字母、数字和连字符`);
    process.exit(1);
  }
  const file = path.join(dir, `${slug}.md`);
  if (fs.existsSync(file)) {
    console.error(`✗ content/projects/${slug}.md 已存在`);
    process.exit(1);
  }
  const status = flags.status ? String(flags.status) : '进行中';
  const started = flags.started ? String(flags.started) : today();
  const content = `---
title: ${yamlStr(title)}
status: ${yamlStr(status)} # 进行中 / 已完成 / 搁置 / 归档
started: ${started}
# ended: 2026-12-31        # 结束或暂停的日期；「进行中」不填会一直画到今天
summary: "用一句话说明这个项目是什么，会显示在首页和项目列表里。"
tags: ${yamlList(flags.tags)}
# links:
#   - label: "GitHub"
#     url: "https://github.com/you/repo"
# artifacts:                # 留存物：最后拿到手的东西
#   - kind: repo            # repo | site | doc | file | image | data | note
#     title: "源码仓库"
#     url: "https://github.com/you/repo"
#     note: "一句话说明"
#   - kind: file
#     title: "设计稿"
#     path: "~/Documents/design.fig"
outcome: "最后留下的结果或结论（支持 **加粗**）。"
---

在这里写项目说明：为什么做、做成了什么样。
`;
  fs.writeFileSync(file, content, 'utf8');
  console.log(`✓ 已创建 content/projects/${slug}.md`);
  console.log('  接下来：补全 summary / outcome / artifacts，然后运行 npm run dev 预览。');
} else {
  const dir = path.join(ROOT, 'content', 'posts');
  fs.mkdirSync(dir, { recursive: true });
  const date = flags.date ? String(flags.date) : today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    console.error('✗ --date 格式应为 YYYY-MM-DD');
    process.exit(1);
  }
  const rawSlug = flags.slug ? String(flags.slug) : `${date}-${slugify(title)}`;
  const slug = uniqueFile(dir, rawSlug);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    console.error(`✗ slug「${slug}」只能用小写字母、数字和连字符`);
    process.exit(1);
  }
  const file = path.join(dir, `${slug}.md`);
  const kind = flags.kind ? String(flags.kind) : '日志';
  const projectLine = flags.project ? `project: ${flags.project}` : '# project: 项目slug      # 关联项目后，这篇会出现在该项目的时间线上';
  const content = `---
title: ${yamlStr(title)}
date: ${date}
${projectLine}
kind: ${yamlStr(kind)} # 日志 / 复盘 / 教程 / 灵感
tags: ${yamlList(flags.tags)}
# summary: "不写的话，会自动取正文开头作为摘要"
# updated: ${date}
---

正文从这里开始。支持标题、列表、表格、代码块和图片。

## 小标题

把过程写下来：当时想做什么、怎么做、哪里卡住了。
`;
  fs.writeFileSync(file, content, 'utf8');
  console.log(`✓ 已创建 content/posts/${slug}.md`);
  console.log('  接下来：写完正文，然后运行 npm run dev 预览。');
}
