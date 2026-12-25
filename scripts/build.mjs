// 构建：Markdown → 预渲染 HTML + 带内容哈希的静态资源 + 预压缩（.br / .gz）
// 运行时（server.mjs）不加载任何本文件的依赖，只做静态文件分发。

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

import site from '../site.config.mjs';
import { loadContent, STATUSES } from './lib/content.mjs';
import {
  renderHome,
  renderProjects,
  renderProject,
  renderLog,
  renderPost,
  renderTags,
  renderPage,
  render404,
  renderFeed,
  renderSitemap,
} from '../src/templates/views.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SRC = path.join(ROOT, 'src');
const PUBLIC = path.join(ROOT, 'public');

const TEXT_EXT = new Set(['.html', '.css', '.js', '.json', '.xml', '.txt', '.svg', '.webmanifest']);
const hash8 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);

function writeFile(rel, content, { compress = true } = {}) {
  const full = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  fs.writeFileSync(full, buf);
  const ext = path.extname(rel).toLowerCase();
  if (compress && TEXT_EXT.has(ext)) {
    const gz = zlib.gzipSync(buf, { level: 9 });
    const br = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
    if (gz.length < buf.length) fs.writeFileSync(`${full}.gz`, gz);
    if (br.length < buf.length) fs.writeFileSync(`${full}.br`, br);
  }
  return buf.length;
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** 把 src/ 下的样式、脚本、字体打成带哈希的 /assets 文件 */
function buildAssets() {
  const assetsDir = path.join(DIST, 'assets');
  fs.mkdirSync(path.join(assetsDir, 'fonts'), { recursive: true });
  const out = {};

  // 字体（已经过 woff2 压缩，不再 gzip）
  const fontSrc = path.join(SRC, 'assets', 'fonts', 'fraunces-latin-wght-normal.woff2');
  const fontBuf = fs.readFileSync(fontSrc);
  const fontName = `fraunces.${hash8(fontBuf)}.woff2`;
  fs.writeFileSync(path.join(assetsDir, 'fonts', fontName), fontBuf);
  out.font = `/assets/fonts/${fontName}`;

  // 样式：tokens → site → syntax
  const cssParts = [
    fs.readFileSync(path.join(SRC, 'styles', 'tokens.css'), 'utf8'),
    fs.readFileSync(path.join(SRC, 'styles', 'site.css'), 'utf8'),
    fs.readFileSync(path.join(SRC, 'styles', 'syntax.css'), 'utf8'),
  ];
  const css = stripCssComments(cssParts.join('\n')).replace('__FONT_FRAUNCES__', out.font);
  const cssBuf = Buffer.from(css, 'utf8');
  const cssName = `site.${hash8(cssBuf)}.css`;
  writeFile(`assets/${cssName}`, cssBuf);
  out.css = `/assets/${cssName}`;

  // 脚本
  for (const [key, file] of [
    ['themeInit', 'theme-init.js'],
    ['client', 'client.js'],
  ]) {
    const buf = fs.readFileSync(path.join(SRC, file));
    const name = `${file.replace(/\.js$/, '')}.${hash8(buf)}.js`;
    writeFile(`assets/${name}`, buf);
    out[key] = `/assets/${name}`;
  }

  return out;
}

function copyPublic() {
  if (!fs.existsSync(PUBLIC)) return;
  const walk = (dir, relBase = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const from = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(from, rel);
      } else {
        writeFile(rel, fs.readFileSync(from));
      }
    }
  };
  walk(PUBLIC);
}

function buildSearchIndex(ctx, projectMap) {
  const items = [];
  for (const p of ctx.posts) {
    const project = p.project ? projectMap.get(p.project) : null;
    items.push({
      type: 'post',
      title: p.title,
      url: p.url,
      summary: p.summary,
      date: p.date,
      haystack: [p.title, p.summary, p.kind, project ? project.title : '', p.tags.join(' '), p.date, p.plain.slice(0, 400)]
        .join(' ')
        .toLowerCase(),
    });
  }
  for (const p of ctx.projects) {
    items.push({
      type: 'project',
      title: p.title,
      url: p.url,
      summary: p.summary,
      date: p.updated,
      haystack: [p.title, p.summary, p.status, p.tags.join(' '), p.started, p.bodyPlain.slice(0, 400)].join(' ').toLowerCase(),
    });
  }
  items.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  return items;
}

export function build({ quiet = false } = {}) {
  const t0 = performance.now();
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  const content = loadContent(ROOT);
  const today = content.today;
  const assets = buildAssets();

  const ctx = {
    site,
    assets,
    today,
    year: today.slice(0, 4),
    statuses: STATUSES,
    projects: content.projects,
    posts: content.posts,
    pages: content.pages,
    sitemapEntries: [],
  };

  const projectMap = new Map(ctx.projects.map((p) => [p.slug, p]));
  const htmlFiles = [];

  const emitPage = (rel, html) => {
    writeFile(rel, html);
    htmlFiles.push(rel);
  };

  /* ---- 首页 / 项目 / 记录 / 标签 ---- */
  emitPage('index.html', renderHome(ctx));
  emitPage('projects/index.html', renderProjects(ctx));
  emitPage('log/index.html', renderLog(ctx));
  emitPage('tags/index.html', renderTags(ctx));

  for (const project of ctx.projects) {
    emitPage(`projects/${project.slug}/index.html`, renderProject(ctx, project));
  }
  ctx.posts.forEach((post, i) => {
    const newer = i > 0 ? ctx.posts[i - 1] : null;
    const older = i < ctx.posts.length - 1 ? ctx.posts[i + 1] : null;
    emitPage(`log/${post.slug}/index.html`, renderPost(ctx, post, newer, older));
  });

  /* ---- 独立页面 ---- */
  for (const page of ctx.pages.values()) {
    emitPage(`${page.slug}/index.html`, renderPage(ctx, page, `/${page.slug}/`));
  }

  /* ---- 404 / feed / sitemap / robots / search ---- */
  emitPage('404.html', render404(ctx));

  const latestPost = ctx.posts[0] ? ctx.posts[0].date : today;
  const latestProject = ctx.projects.map((p) => p.updated).sort().pop() || today;
  const latestAny = [latestPost, latestProject, today].sort().pop();

  ctx.sitemapEntries = [
    { loc: '/', lastmod: latestAny },
    { loc: '/projects/', lastmod: latestProject },
    ...ctx.projects.map((p) => ({ loc: p.url, lastmod: p.updated > p.endDate ? p.updated : p.endDate })),
    { loc: '/log/', lastmod: latestPost },
    ...ctx.posts.map((p) => ({ loc: p.url, lastmod: p.updated || p.date })),
    { loc: '/tags/', lastmod: latestAny },
    ...[...ctx.pages.values()].map((p) => ({ loc: `/${p.slug}/`, lastmod: p.updated || today })),
  ];

  writeFile('feed.xml', renderFeed(ctx));
  writeFile('sitemap.xml', renderSitemap(ctx));
  writeFile(
    'robots.txt',
    `User-agent: *\nAllow: /\n\nSitemap: ${site.url.replace(/\/+$/, '')}/sitemap.xml\n`
  );
  const searchItems = buildSearchIndex(ctx, projectMap);
  writeFile('search.json', JSON.stringify(searchItems));

  /* ---- public/ 原样复制 ---- */
  copyPublic();

  const elapsed = Math.round(performance.now() - t0);

  const result = {
    elapsed,
    htmlFiles,
    pageCount: htmlFiles.length,
    projectCount: ctx.projects.length,
    postCount: ctx.posts.length,
    artifactCount: ctx.projects.reduce((n, p) => n + p.artifactCount, 0),
    searchItems: searchItems.length,
    today,
  };

  if (!quiet) {
    console.log(`✓ 构建完成：${result.pageCount} 个 HTML，${result.projectCount} 个项目，${result.postCount} 篇记录，${result.artifactCount} 件留存物（${elapsed} ms）`);
  }
  return result;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  try {
    build();
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exitCode = 1;
  }
}
