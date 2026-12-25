// 自检：性能预算 + 站内链接 + 内容提醒。
// 运行：npm run check（会先构建一次，再检查 dist/ 的产物）

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { loadContent } from './lib/content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const KB = 1024;
const fmt = (n) => `${(n / KB).toFixed(1).padStart(6)} KB`;

// 传输预算（单位 KB，按 brotli 后的体积；字体本身就是 woff2，按原大小）
const BUDGET = {
  htmlHomeBr: 12,
  htmlAnyBr: 14,
  cssBr: 12,
  jsTotalBr: 6,
  fontRaw: 40,
  firstLoadBr: 96,
  searchJsonBr: 14,
};

function gzipSize(buf, file) {
  if (fs.existsSync(`${file}.gz`)) return fs.statSync(`${file}.gz`).size;
  return zlib.gzipSync(buf, { level: 9 }).length;
}
function brSize(buf, file) {
  if (fs.existsSync(`${file}.br`)) return fs.statSync(`${file}.br`).size;
  return zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
}

function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), rel));
    else if (!rel.endsWith('.gz') && !rel.endsWith('.br')) out.push(rel);
  }
  return out;
}

function main() {
  const result = build({ quiet: true });
  console.log(`构建：${result.pageCount} 个 HTML · ${result.projectCount} 个项目 · ${result.postCount} 篇记录 · ${result.artifactCount} 件留存物 · ${result.elapsed} ms\n`);

  const failures = [];
  const files = walk(DIST);
  const info = new Map();
  for (const rel of files) {
    const full = path.join(DIST, rel);
    const buf = fs.readFileSync(full);
    info.set(`/${rel}`, { rel, raw: buf.length, gz: gzipSize(buf, full), br: brSize(buf, full) });
  }

  /* ---- 1. 首屏资源 ---- */
  const home = info.get('/index.html');
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const refs = [...new Set([...html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))];
  let firstLoadRaw = 0;
  let firstLoadBr = 0;
  let cssBr = 0;
  let jsBr = 0;
  let fontRaw = 0;

  console.log('首页加载的资源（构建时已哈希、预压缩）');
  console.log('  资源                              原始       gzip     brotli');
  const row = (label, it) => console.log(`  ${label.padEnd(32)} ${fmt(it.raw)}  ${fmt(it.gz)}  ${fmt(it.br)}`);
  row('/index.html', home);
  firstLoadRaw += home.raw;
  firstLoadBr += home.br;
  for (const ref of refs) {
    const it = info.get(ref);
    if (!it) {
      failures.push(`首页引用了不存在的资源：${ref}`);
      continue;
    }
    row(ref.replace(/^\/assets\//, ''), it);
    firstLoadRaw += it.raw;
    // 字体已经是 woff2，不再二次压缩；其余按 brotli 传输体积计
    firstLoadBr += ref.endsWith('.woff2') ? it.raw : it.br;
    if (ref.endsWith('.css')) cssBr += it.br;
    if (ref.endsWith('.js')) jsBr += it.br;
    if (ref.endsWith('.woff2')) fontRaw += it.raw;
  }
  console.log(`  首屏合计（brotli 传输）≈ ${(firstLoadBr / KB).toFixed(1)} KB（预算 ${BUDGET.firstLoadBr} KB）；未压缩合计 ${(firstLoadRaw / KB).toFixed(1)} KB\n`);

  const check = (label, value, limit, unit = 'KB') => {
    const ok = value <= limit;
    console.log(`  ${ok ? '✓' : '✗'} ${label}：${value.toFixed(1)} ${unit} / 预算 ${limit} ${unit}`);
    if (!ok) failures.push(`${label} 超出预算：${value.toFixed(1)} ${unit} > ${limit} ${unit}`);
  };

  console.log('性能预算');
  check('首页 HTML（brotli）', home.br / KB, BUDGET.htmlHomeBr);
  check('样式表（brotli）', cssBr / KB, BUDGET.cssBr);
  check('脚本合计（brotli）', jsBr / KB, BUDGET.jsTotalBr);
  check('展示字体 Fraunces（woff2）', fontRaw / KB, BUDGET.fontRaw);
  check('首页首屏合计（brotli）', firstLoadBr / KB, BUDGET.firstLoadBr);
  const search = info.get('/search.json');
  if (search) check('搜索索引 search.json（brotli）', search.br / KB, BUDGET.searchJsonBr);

  const htmlFiles = files.filter((f) => f.endsWith('.html'));
  let biggest = { rel: '', br: 0 };
  for (const f of htmlFiles) {
    const it = info.get(`/${f}`);
    if (it.br > biggest.br) biggest = { rel: f, br: it.br };
  }
  check(`最大的 HTML（${biggest.rel}，brotli）`, biggest.br / KB, BUDGET.htmlAnyBr);
  console.log(`  全部 HTML ${htmlFiles.length} 个，中位 brotli ${(htmlFiles.map((f) => info.get(`/${f}`).br).sort((a, b) => a - b)[Math.floor(htmlFiles.length / 2)] / KB).toFixed(1)} KB\n`);

  /* ---- 2. 站内链接 ---- */
  console.log('站内链接');
  const exists = (target) => {
    const clean = target.split('#')[0].split('?')[0];
    if (!clean || clean === '/') return fs.existsSync(path.join(DIST, 'index.html'));
    let rel = decodeURIComponent(clean).replace(/^\/+/, '');
    if (clean.endsWith('/')) rel += 'index.html';
    return fs.existsSync(path.join(DIST, rel));
  };
  let linkCount = 0;
  const broken = [];
  for (const f of htmlFiles) {
    const src = fs.readFileSync(path.join(DIST, f), 'utf8');
    const urls = new Set();
    for (const m of src.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const u = m[1];
      if (!u || !u.startsWith('/') || u.startsWith('//')) continue;
      if (u === '/health') continue;
      urls.add(u.split('#')[0]);
    }
    for (const u of urls) {
      linkCount += 1;
      if (!exists(u)) broken.push(`${f} → ${u}`);
    }
  }
  if (broken.length) {
    console.log(`  ✗ 发现 ${broken.length} 个失效的内部链接：`);
    for (const b of broken.slice(0, 30)) console.log(`     ${b}`);
    failures.push(`${broken.length} 个失效的内部链接`);
  } else {
    console.log(`  ✓ ${linkCount} 个内部链接全部可达`);
  }
  console.log('');

  /* ---- 3. 内容提醒 ---- */
  console.log('内容体检');
  const content = loadContent(ROOT);
  const notes = [];
  for (const p of content.projects) {
    if (!p.artifacts.length) notes.push(`项目《${p.title}》还没有登记留存物（artifacts）`);
    if (!p.posts.length) notes.push(`项目《${p.title}》还没有过程记录`);
  }
  const loose = content.posts.filter((p) => !p.project);
  console.log(`  ${content.projects.length} 个项目 · ${content.posts.length} 篇记录 · ${content.pages.size} 个独立页面 · ${content.projects.reduce((n, p) => n + p.artifacts.length, 0)} 件留存物`);
  if (loose.length) console.log(`  · ${loose.length} 篇独立记录没有关联项目（不算错，只是提醒）`);
  for (const n of notes) console.log(`  · ${n}`);
  if (!notes.length && !loose.length) console.log('  ✓ 每个项目都有留存物与过程记录');
  console.log('');

  /* ---- 4. 产物概览 ---- */
  const totalRaw = [...info.values()].reduce((n, it) => n + it.raw, 0);
  const totalBr = [...info.values()].reduce((n, it) => n + it.br, 0);
  console.log(`产物：${files.length} 个文件，原始 ${(totalRaw / KB).toFixed(0)} KB，预压缩后合计 ${(totalBr / KB).toFixed(0)} KB（dist/ 可整体放进 15 GiB 应用磁盘）`);

  if (failures.length) {
    console.log(`\n✗ 自检未通过（${failures.length} 项）：`);
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('\n✓ 自检通过：性能预算、站内链接都正常。');
  }
}

main();
