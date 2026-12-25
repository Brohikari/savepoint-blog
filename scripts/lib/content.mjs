// 读取并校验 content/ 下的 Markdown：项目、过程记录、独立页面。
// 数据以 git 仓库里的纯文本为准 —— Altare 免费套餐只保留 3 天日志、3 个快照，
// 内容真正的「留存」是这些 .md 文件本身。

import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import hljs from 'highlight.js';

export const STATUSES = {
  进行中: { key: 'active', symbol: '◉', tone: 'tone-active', order: 0, ongoing: true },
  已完成: { key: 'done', symbol: '✓', tone: 'tone-done', order: 1 },
  搁置: { key: 'paused', symbol: '◌', tone: 'tone-paused', order: 2 },
  归档: { key: 'archived', symbol: '▣', tone: 'tone-archived', order: 3 },
};

export const KINDS = {
  日志: { key: 'log', tone: 'kind--log', desc: '当天做了什么、遇到什么' },
  复盘: { key: 'retro', tone: 'kind--retro', desc: '结束或告一段落时的回看' },
  教程: { key: 'howto', tone: 'kind--howto', desc: '可复用的步骤与方法' },
  灵感: { key: 'note', tone: 'kind--note', desc: '还没成形的小想法' },
};

export const ARTIFACT_KINDS = ['repo', 'site', 'doc', 'file', 'image', 'data', 'note'];

/* ---------------- 基础工具 ---------------- */

export const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const pad = (n) => String(n).padStart(2, '0');
const DAY_MS = 86400000;

export function todayIso() {
  const now = new Date();
  if (process.env.SOURCE_DATE_EPOCH) return new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString().slice(0, 10);
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isoToUtc(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export const dayNumber = (iso) => Math.floor(isoToUtc(iso) / DAY_MS);
export const addDays = (iso, n) => new Date(isoToUtc(iso) + n * DAY_MS).toISOString().slice(0, 10);
export const yearOf = (iso) => Number(iso.slice(0, 4));
export const daysBetween = (a, b) => dayNumber(b) - dayNumber(a) + 1;

export function formatCN(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

export function formatDot(iso, short = false) {
  const [y, m, d] = iso.split('-').map(Number);
  return short ? `${m}月${d}日` : `${y}.${pad(m)}.${pad(d)}`;
}

export function formatShort(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日`;
}

export function weekdayCN(iso) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(isoToUtc(iso)).getUTCDay()];
}

function toIsoDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value.trim());
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      const d = Number(m[3]);
      const probe = new Date(Date.UTC(y, mo - 1, d));
      if (probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d) {
        return `${y}-${pad(mo)}-${pad(d)}`;
      }
    }
  }
  return null;
}

function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value)
    .split(/[,，]/)
    .map((v) => v.trim())
    .filter(Boolean);
}

/* ---------------- Markdown ---------------- */

const slugify = (text) =>
  String(text)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}\-_]/gu, '') || 'section';

function makeMarkdown() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
    highlight(code, lang) {
      const language = (lang || '').trim().toLowerCase();
      if (language && hljs.getLanguage(language)) {
        try {
          const html = hljs.highlight(code, { language, ignoreIllegals: true }).value;
          return `<pre class="hljs"><code class="language-${esc(language)}">${html}</code></pre>`;
        } catch {
          /* 落到纯文本 */
        }
      }
      return `<pre class="hljs"><code>${esc(code)}</code></pre>`;
    },
  });

  md.use(anchor, { level: [2, 3], slugify, permalink: false, tabIndex: false });

  const defaultFence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, options, env, self) =>
    `<div class="code-block">${defaultFence(tokens, idx, options, env, self)}</div>`;

  md.renderer.rules.table_open = () => '<div class="table-wrap"><table>';
  md.renderer.rules.table_close = () => '</table></div>';

  const defaultLinkOpen = md.renderer.rules.link_open || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const href = tokens[idx].attrGet('href') || '';
    if (/^https?:\/\//i.test(href)) {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  const defaultImage = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    tokens[idx].attrSet('loading', 'lazy');
    tokens[idx].attrSet('decoding', 'async');
    return defaultImage(tokens, idx, options, env, self);
  };

  return md;
}

const md = makeMarkdown();

export function textStats(plain) {
  const cjk = (plain.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const latin = (plain.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return {
    cjk,
    latin,
    words: cjk + latin,
    minutes: Math.max(1, Math.ceil(cjk / 360 + latin / 220)),
  };
}

/** 渲染完整 Markdown：返回 html、目录（h2/h3）与纯文本统计 */
export function renderMarkdown(source) {
  const env = {};
  const tokens = md.parse(source || '', env);
  const toc = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.type === 'heading_open' && (t.tag === 'h2' || t.tag === 'h3')) {
      const inline = tokens[i + 1];
      // 只取纯文字（text / code_inline），去掉反引号、加粗符号等 Markdown 标记
      const text =
        inline && inline.type === 'inline' && Array.isArray(inline.children)
          ? inline.children
              .map((c) => (c.type === 'text' || c.type === 'code_inline' ? c.content : ''))
              .join('')
              .trim()
          : '';
      const id = t.attrGet('id');
      if (id && text) toc.push({ level: Number(t.tag.slice(1)), id, text });
    }
  }
  const html = md.renderer.render(tokens, md.options, env);
  const plain = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { html, toc, plain, stats: textStats(plain) };
}

export function renderInline(source) {
  return md.renderInline(source || '');
}

/* ---------------- 读取内容 ---------------- */

function readDir(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort();
}

function parseFile(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const parsed = matter(raw);
  return { data: parsed.data || {}, body: (parsed.content || '').trim() };
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

export function loadContent(root) {
  const errors = [];
  const contentDir = path.join(root, 'content');
  const today = todayIso();

  /* ---- 项目 ---- */
  const projects = [];
  const projectSeen = new Set();
  for (const file of readDir(path.join(contentDir, 'projects'), '.md')) {
    const rel = `content/projects/${file}`;
    const { data, body } = parseFile(path.join(contentDir, 'projects', file));
    const slug = String(data.slug || file.replace(/\.md$/, '')).trim();
    const before = errors.length;

    if (!SLUG_RE.test(slug)) errors.push(`${rel}: slug「${slug}」只能用小写字母、数字和连字符`);
    if (projectSeen.has(slug)) errors.push(`${rel}: 项目 slug「${slug}」重复`);
    projectSeen.add(slug);
    if (!data.title) errors.push(`${rel}: 缺少 title`);
    if (!data.summary) errors.push(`${rel}: 缺少 summary（一句话说明这个项目是什么）`);

    const status = String(data.status || '').trim();
    const statusMeta = STATUSES[status];
    if (!statusMeta) errors.push(`${rel}: status「${status}」无效，可选：${Object.keys(STATUSES).join(' / ')}`);

    const started = toIsoDate(data.started);
    if (!started) errors.push(`${rel}: started 缺失或格式不对（应为 2026-01-31）`);
    const endedRaw = data.ended == null || data.ended === '' ? null : toIsoDate(data.ended);
    if (data.ended != null && data.ended !== '' && !endedRaw) errors.push(`${rel}: ended 格式不对（应为 2026-01-31）`);
    if (started && endedRaw && endedRaw < started) errors.push(`${rel}: ended（${endedRaw}）早于 started（${started}）`);

    // 进行中且没写结束日期 → 画到今天；其它状态没写 ended → 视为当天结束
    const isOngoing = Boolean(statusMeta && statusMeta.ongoing && !endedRaw);
    const endDate = endedRaw || (isOngoing ? today : started);

    const links = (Array.isArray(data.links) ? data.links : []).map((l) => ({
      label: String(l.label || l.url || '').trim(),
      url: String(l.url || '').trim(),
    })).filter((l) => l.url);

    const artifacts = (Array.isArray(data.artifacts) ? data.artifacts : []).map((a) => {
      const kind = String(a.kind || 'file').trim();
      if (!ARTIFACT_KINDS.includes(kind)) errors.push(`${rel}: 留存物「${a.title || '?'}」的 kind「${kind}」无效，可选：${ARTIFACT_KINDS.join(' / ')}`);
      return {
        kind,
        title: String(a.title || '未命名留存物').trim(),
        note: a.note ? String(a.note).trim() : '',
        url: a.url ? String(a.url).trim() : '',
        path: a.path ? String(a.path).trim() : '',
      };
    });

    if (errors.length > before) continue;

    const rendered = renderMarkdown(body);
    const outcomeHtml = data.outcome ? renderInline(String(data.outcome)) : '';

    projects.push({
      slug,
      title: String(data.title).trim(),
      status,
      statusMeta,
      started,
      ended: endedRaw,
      ongoing: isOngoing,
      endDate,
      days: daysBetween(started, endDate),
      summary: String(data.summary).trim(),
      tags: toList(data.tags),
      links,
      artifacts,
      body,
      bodyHtml: rendered.html,
      bodyPlain: rendered.plain,
      outcomeHtml,
      sample: Boolean(data.sample),
      url: `/projects/${slug}/`,
      posts: [],
    });
  }

  const projectBySlug = new Map(projects.map((p) => [p.slug, p]));

  /* ---- 过程记录 ---- */
  const posts = [];
  const postSeen = new Set();
  const includeDrafts = process.argv.includes('--drafts') || process.env.INCLUDE_DRAFTS === '1';
  for (const file of readDir(path.join(contentDir, 'posts'), '.md')) {
    const rel = `content/posts/${file}`;
    const { data, body } = parseFile(path.join(contentDir, 'posts', file));
    const slug = String(data.slug || file.replace(/\.md$/, '')).trim();
    const before = errors.length;

    if (!SLUG_RE.test(slug)) errors.push(`${rel}: 文件名 / slug「${slug}」只能用小写字母、数字和连字符`);
    if (postSeen.has(slug)) errors.push(`${rel}: 记录 slug「${slug}」重复`);
    postSeen.add(slug);
    if (!data.title) errors.push(`${rel}: 缺少 title`);

    const date = toIsoDate(data.date);
    if (!date) errors.push(`${rel}: date 缺失或格式不对（应为 2026-12-25）`);
    const updatedRaw = data.updated == null || data.updated === '' ? null : toIsoDate(data.updated);
    if (data.updated != null && data.updated !== '' && !updatedRaw) errors.push(`${rel}: updated 格式不对`);

    const kind = String(data.kind || '日志').trim();
    const kindMeta = KINDS[kind];
    if (!kindMeta) errors.push(`${rel}: kind「${kind}」无效，可选：${Object.keys(KINDS).join(' / ')}`);

    const projectSlug = data.project ? String(data.project).trim() : null;
    if (projectSlug && !projectBySlug.has(projectSlug)) {
      errors.push(`${rel}: project「${projectSlug}」找不到对应项目（content/projects/${projectSlug}.md）`);
    }

    if (errors.length > before) continue;
    if (data.draft === true && !includeDrafts) continue;

    const rendered = renderMarkdown(body);
    const summary = data.summary ? String(data.summary).trim() : `${rendered.plain.slice(0, 84)}${rendered.plain.length > 84 ? '…' : ''}`;
    const project = projectSlug ? projectBySlug.get(projectSlug) : null;

    posts.push({
      slug,
      title: String(data.title).trim(),
      date,
      updated: updatedRaw,
      kind,
      kindMeta,
      project: projectSlug,
      tags: toList(data.tags),
      summary,
      draft: Boolean(data.draft),
      sample: data.sample != null ? Boolean(data.sample) : Boolean(project && project.sample),
      html: rendered.html,
      toc: rendered.toc,
      plain: rendered.plain,
      words: rendered.stats.words,
      minutes: rendered.stats.minutes,
      url: `/log/${slug}/`,
      year: yearOf(date),
    });
  }

  posts.sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug) : a.date < b.date ? 1 : -1));

  // 把过程记录挂回项目（按时间正序，像一本日志）
  for (const post of posts) {
    if (post.project) projectBySlug.get(post.project).posts.push(post);
  }
  for (const project of projects) {
    project.posts.sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug) : a.date < b.date ? -1 : 1));
    project.updated = project.posts.length ? project.posts[project.posts.length - 1].date : project.started;
    project.artifactCount = project.artifacts.length;
  }

  /* ---- 独立页面 ---- */
  const pages = new Map();
  for (const file of readDir(path.join(contentDir, 'pages'), '.md')) {
    const { data, body } = parseFile(path.join(contentDir, 'pages', file));
    const slug = file.replace(/\.md$/, '');
    const rendered = renderMarkdown(body);
    pages.set(slug, {
      slug,
      title: String(data.title || slug),
      summary: data.summary ? String(data.summary).trim() : '',
      html: rendered.html,
      toc: rendered.toc,
      plain: rendered.plain,
      updated: data.updated ? toIsoDate(data.updated) : null,
    });
  }

  if (errors.length) {
    const err = new Error(`内容校验失败（${errors.length} 处）：\n  - ${errors.join('\n  - ')}`);
    err.errors = errors;
    throw err;
  }

  return { projects, posts, pages, today };
}
