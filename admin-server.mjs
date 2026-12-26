// 存档点 · 编辑台后端（/admin 与 /api/admin/*）
// 只在设置了环境变量 ADMIN_PASSWORD 后启用。
// 保存方式：通过 GitHub Contents API 把内容提交到仓库 → 仓库 Webhook → Altare 部署钩子 → 自动重新构建上线。
// 只用 Node 内置能力（crypto / fs / path / fetch）；pinyin-pro 仅在新建记录生成 slug 时按需 import。

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_DIR = path.join(ROOT, 'admin');

const COOKIE_NAME = 'sp_admin';
const SESSION_TTL = 7 * 24 * 60 * 60; // 7 天（秒）
const MAX_BODY = 256 * 1024;
const MAX_TEXT = 200 * 1024;

const STATUSES = new Set(['进行中', '已完成', '搁置', '归档']);
const KINDS = new Set(['日志', '复盘', '教程', '灵感']);

const TYPES = {
  posts: 'content/posts',
  projects: 'content/projects',
  pages: 'content/pages',
};

const STATIC_ADMIN = {
  '/admin': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/admin/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/admin/app.css': { file: 'app.css', type: 'text/css; charset=utf-8' },
  '/admin/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
};

const FILE_RE = /^content\/(posts|projects|pages)\/[a-z0-9][a-z0-9-]*\.md$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

/* ------------------------------------------------------------------ */
/* 配置与会话                                                          */
/* ------------------------------------------------------------------ */

export function adminConfig(env = process.env) {
  return {
    password: env.ADMIN_PASSWORD || '',
    secret: env.ADMIN_SESSION_SECRET || '',
    token: env.GITHUB_TOKEN || '',
    repo: env.GITHUB_REPO || 'Brohikari/savepoint-blog',
    branch: env.GITHUB_BRANCH || 'main',
    // GitHub OAuth App（可选）：配置后登录页变成「使用 GitHub 登录」，登录后用它下发的令牌读写仓库
    clientId: env.GITHUB_CLIENT_ID || '',
    clientSecret: env.GITHUB_CLIENT_SECRET || '',
    allowedLogin: env.GITHUB_LOGIN || 'Brohikari',
  };
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest();
const hmacHex = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');
const sessionKey = (cfg) => sha256(`${cfg.password}|${cfg.secret}|savepoint-admin-v2`);

/** 会话 Cookie：`过期时间.base64url(GitHub 令牌或 -).签名`（密码登录不带令牌，用 '-' 占位） */
function issueSession(cfg, token = '') {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL;
  const tb = token ? Buffer.from(token, 'utf8').toString('base64url') : '-';
  const sig = hmacHex(sessionKey(cfg), `${exp}.${tb}`);
  return `${exp}.${tb}.${sig}`;
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/** 校验会话 Cookie，返回 { exp, token } 或 null */
function parseSession(cfg, req) {
  const raw = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [expRaw, tb, sig] = parts;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  const expected = hmacHex(sessionKey(cfg), `${expRaw}.${tb}`);
  if (!safeEqual(sig, expected)) return null;
  let token = '';
  if (tb !== '-') {
    try {
      token = Buffer.from(tb, 'base64url').toString('utf8');
    } catch {
      token = '';
    }
  }
  return { exp, token };
}

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('请求体太大'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求不是有效的 JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  return m ? { fm: m[1], body: m[2] } : null;
}

function fmValue(fm, key) {
  const m = new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(fm);
  if (!m) return '';
  const raw = m[1].trim();
  // 带引号的值：取到配对的结束引号为止（后面可以跟行尾注释）
  if (raw.startsWith('"')) {
    let end = -1;
    for (let i = 1; i < raw.length; i += 1) {
      if (raw[i] === '"' && raw[i - 1] !== '\\') {
        end = i;
        break;
      }
    }
    if (end > 0) {
      try {
        return String(JSON.parse(raw.slice(0, end + 1))).trim();
      } catch {
        return raw.slice(1, end).trim();
      }
    }
  } else if (raw.startsWith("'")) {
    const end = raw.indexOf("'", 1);
    if (end > 0) return raw.slice(1, end).replace(/''/g, "'").trim();
  }
  // 未加引号的值：去掉行尾的「 # 注释」
  const hash = raw.search(/\s+#/);
  return (hash === -1 ? raw : raw.slice(0, hash)).trim();
}

function validIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}

/** 校验一份要提交的 Markdown 文本；返回错误文案数组（空数组 = 通过） */
function validateText(filePath, text) {
  if (typeof text !== 'string' || !text.trim()) return ['内容为空'];
  if (text.length > MAX_TEXT) return ['内容太长（超过 200 KB）'];
  if (!filePath.startsWith('content/')) return ['路径不合法'];
  const parts = frontMatter(text);
  if (!parts) return ['缺少 front matter：文件要以 --- 开头的头部块起始，并用另一行 --- 结束'];
  const { fm } = parts;
  const errors = [];
  const title = fmValue(fm, 'title');
  if (!title) errors.push('缺少 title（标题）');

  if (filePath.startsWith('content/posts/')) {
    const date = fmValue(fm, 'date');
    if (!validIsoDate(date)) errors.push('date 缺失或格式不对（应为 YYYY-MM-DD）');
    const kind = fmValue(fm, 'kind') || '日志';
    if (!KINDS.has(kind)) errors.push('kind 只能是：日志 / 复盘 / 教程 / 灵感');
    if (fmValue(fm, 'updated') && !validIsoDate(fmValue(fm, 'updated'))) errors.push('updated 格式应为 YYYY-MM-DD');
    const draft = fmValue(fm, 'draft');
    if (draft && !['true', 'false'].includes(draft)) errors.push('draft 只能是 true 或 false');
    const project = fmValue(fm, 'project');
    if (project && !SLUG_RE.test(project)) errors.push('project 只能是小写字母、数字和连字符组成的项目 slug');
  } else if (filePath.startsWith('content/projects/')) {
    const status = fmValue(fm, 'status');
    if (!STATUSES.has(status)) errors.push('status 只能是：进行中 / 已完成 / 搁置 / 归档');
    const started = fmValue(fm, 'started');
    if (!validIsoDate(started)) errors.push('started 缺失或格式不对（应为 YYYY-MM-DD）');
    const ended = fmValue(fm, 'ended');
    if (ended && !validIsoDate(ended)) errors.push('ended 格式应为 YYYY-MM-DD');
    if (started && ended && validIsoDate(started) && validIsoDate(ended) && ended < started) errors.push('ended 不能早于 started');
    if (!fmValue(fm, 'summary')) errors.push('缺少 summary（一句话简介）');
  } else if (filePath.startsWith('content/pages/')) {
    // 独立页面只要求有 title
  }
  return errors;
}

async function slugify(title) {
  const clean = String(title || '').trim();
  if (!clean) return '';
  try {
    const { pinyin } = await import('pinyin-pro');
    const parts = pinyin(clean, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
    return (
      parts
        .join(' ')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48)
        .replace(/-+$/g, '') || 'post'
    );
  } catch {
    return 'post';
  }
}

/* ------------------------------------------------------------------ */
/* GitHub Contents API                                                  */
/* ------------------------------------------------------------------ */

const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

class AdminError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function gh(cfg, apiPath, { method = 'GET', body, raw = false } = {}) {
  let res;
  try {
    res = await fetch(`https://api.github.com${apiPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'savepoint-admin',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    throw new AdminError(502, `连不上 GitHub：${err.message}`);
  }
  if (res.status === 401) throw new AdminError(401, 'GitHub 授权已失效，请退出后重新登录');
  if (res.status === 403) throw new AdminError(502, 'GitHub 拒绝了请求：令牌权限不足或触发了速率限制');
  return res;
}

async function ghErrorMessage(res) {
  try {
    const j = await res.json();
    if (res.status === 404) return '找不到仓库或文件（检查 GITHUB_REPO / GITHUB_BRANCH，以及令牌是否有该仓库的权限）';
    if (res.status === 409) return '文件刚被别处修改过，请刷新后重试';
    return j.message || `GitHub 返回 ${res.status}`;
  } catch {
    return `GitHub 返回 ${res.status}`;
  }
}

function requireToken(cfg) {
  if (!cfg.token) throw new AdminError(503, '还没有配置 GITHUB_TOKEN：在 Altare 应用的环境变量里加上后重新部署，才能保存与读取内容');
}

function parseListMeta(filePath, text) {
  const meta = { title: '', date: '', status: '', kind: '', draft: false };
  const parts = frontMatter(text);
  if (!parts) return meta;
  meta.title = fmValue(parts.fm, 'title') || path.basename(filePath, '.md');
  meta.date = fmValue(parts.fm, 'date');
  meta.status = fmValue(parts.fm, 'status');
  meta.kind = fmValue(parts.fm, 'kind') || (filePath.startsWith('content/posts/') ? '日志' : '');
  meta.draft = fmValue(parts.fm, 'draft') === 'true';
  return meta;
}

async function listFiles(cfg, type) {
  requireToken(cfg);
  const dir = TYPES[type];
  if (!dir) throw new AdminError(400, '未知的内容类型');
  const res = await gh(cfg, `/repos/${cfg.repo}/contents/${encPath(dir)}?ref=${encodeURIComponent(cfg.branch)}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new AdminError(res.status === 404 ? 404 : 502, await ghErrorMessage(res));
  const arr = await res.json();
  const files = (Array.isArray(arr) ? arr : []).filter((e) => e.type === 'file' && e.name.endsWith('.md'));

  const items = await Promise.all(
    files.map(async (f) => {
      const filePath = `${dir}/${f.name}`;
      let meta = { title: f.name.replace(/\.md$/, ''), date: '', status: '', kind: '', draft: false };
      try {
        const raw = await gh(cfg, `/repos/${cfg.repo}/contents/${encPath(filePath)}?ref=${encodeURIComponent(cfg.branch)}`, { raw: true });
        if (raw.ok) meta = parseListMeta(filePath, await raw.text());
      } catch {
        /* 单个文件读取失败不影响整个列表 */
      }
      return { path: filePath, name: f.name, sha: f.sha, size: f.size, ...meta };
    })
  );

  if (type === 'posts') {
    items.sort((a, b) => (a.date === b.date ? b.name.localeCompare(a.name) : a.date < b.date ? 1 : -1));
  } else if (type === 'projects') {
    const order = { 进行中: 0, 已完成: 1, 搁置: 2, 归档: 3 };
    items.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.name.localeCompare(b.name));
  } else {
    items.sort((a, b) => a.name.localeCompare(b.name));
  }
  return items;
}

async function readFile(cfg, filePath) {
  requireToken(cfg);
  const res = await gh(cfg, `/repos/${cfg.repo}/contents/${encPath(filePath)}?ref=${encodeURIComponent(cfg.branch)}`);
  if (res.status === 404) throw new AdminError(404, '文件不存在');
  if (!res.ok) throw new AdminError(502, await ghErrorMessage(res));
  const data = await res.json();
  const text = Buffer.from(data.content || '', 'base64').toString('utf8');
  return { path: filePath, sha: data.sha, text };
}

async function saveFile(cfg, { path: filePath, text, sha, message }) {
  requireToken(cfg);
  const errors = validateText(filePath, text);
  if (errors.length) throw new AdminError(422, `内容校验失败：${errors.join('；')}`);

  // 关联的项目必须存在，否则构建会失败
  if (filePath.startsWith('content/posts/')) {
    const parts = frontMatter(text);
    const project = parts ? fmValue(parts.fm, 'project') : '';
    if (project) {
      const check = await gh(cfg, `/repos/${cfg.repo}/contents/content/projects/${encodeURIComponent(project)}.md?ref=${encodeURIComponent(cfg.branch)}`, { raw: true });
      if (check.status === 404) throw new AdminError(422, `内容校验失败：关联的项目「${project}」不存在（content/projects/${project}.md）`);
      if (!check.ok) throw new AdminError(502, await ghErrorMessage(check));
    }
  }

  const exists = Boolean(sha);
  const payload = {
    message: message || `${exists ? '编辑' : '新增'} ${filePath.replace(/^content\//, '')}（网页编辑台）`,
    content: Buffer.from(text, 'utf8').toString('base64'),
    branch: cfg.branch,
  };
  if (sha) payload.sha = sha;

  const res = await gh(cfg, `/repos/${cfg.repo}/contents/${encPath(filePath)}`, { method: 'PUT', body: payload });
  if (res.status === 409 || (res.status === 422 && !sha)) {
    throw new AdminError(409, exists ? await ghErrorMessage(res) : '文件已存在：换一个 slug，或打开已有文件编辑');
  }
  if (!res.ok) {
    const msg = res.status === 422 ? ((await res.json().catch(() => ({}))).message || '提交被拒绝') : await ghErrorMessage(res);
    throw new AdminError(res.status === 404 ? 404 : 502, msg);
  }
  const data = await res.json();
  return {
    ok: true,
    path: filePath,
    sha: data.content && data.content.sha,
    commit: data.commit && data.commit.sha ? data.commit.sha.slice(0, 7) : '',
    url: (data.commit && data.commit.html_url) || '',
  };
}

async function deleteFile(cfg, { path: filePath, sha }) {
  requireToken(cfg);
  if (!sha) throw new AdminError(400, '缺少文件版本号 sha，请刷新后重试');
  const res = await gh(cfg, `/repos/${cfg.repo}/contents/${encPath(filePath)}`, {
    method: 'DELETE',
    body: { message: `删除 ${filePath.replace(/^content\//, '')}（网页编辑台）`, sha, branch: cfg.branch },
  });
  if (!res.ok) throw new AdminError(res.status === 404 ? 404 : res.status === 409 ? 409 : 502, await ghErrorMessage(res));
  const data = await res.json();
  return { ok: true, commit: data.commit && data.commit.sha ? data.commit.sha.slice(0, 7) : '' };
}

/* ------------------------------------------------------------------ */
/* 路由处理                                                            */
/* ------------------------------------------------------------------ */

export function createAdmin({ env = process.env, securityHeaders = {} } = {}) {
  const cfg = adminConfig(env);
  const enabled = Boolean(cfg.password);
  const oauthEnabled = Boolean(cfg.clientId && cfg.clientSecret);
  /** ip -> { count, resetAt } 登录失败计数 */
  const attempts = new Map();

  function json(res, status, obj, extraHeaders = {}) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Length': String(Buffer.byteLength(body)),
      ...securityHeaders,
      ...extraHeaders,
    });
    res.end(body);
  }

  function text(res, status, body, headers = {}) {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders, ...headers });
    res.end(body);
  }

  function clientIp(req) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd || req.socket.remoteAddress || 'unknown';
  }

  function cookieHeader(req, value, maxAge, opts = {}) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
    const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') || Boolean(req.socket.encrypted) || !local;
    const name = opts.name || COOKIE_NAME;
    const cookiePath = opts.path || '/';
    const sameSite = opts.sameSite || 'Strict';
    return `${name}=${encodeURIComponent(value)}; Path=${cookiePath}; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  }

  /** 当前请求对外的站点地址（用于 OAuth 回调地址，必须与注册的 https 回调一致） */
  function baseUrl(req) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
    // 网关回源是明文、转发的协议头可能是 http，不可信：只有本地开发才用 http，线上一律 https
    const fwd = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    const https = fwd.includes('https') || Boolean(req.socket.encrypted) || !local;
    return `${https ? 'https' : 'http'}://${host}`;
  }

  function htmlMessage(res, status, title, detail) {
    const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} · 存档点编辑台</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;background:#e7ece6;color:#15201c}main{max-width:26rem;padding:1.8rem;background:#f8faf6;border:1px solid #c6d0c7;border-radius:14px}h1{margin:0 0 .6rem;font-size:1.25rem}p{margin:0 0 1rem;line-height:1.7;color:#3b4b44}a{color:#9e2f17;font-weight:600}</style></head><body><main><h1>${title}</h1><p>${detail}</p><p><a href="/admin">← 返回编辑台</a></p></main></body></html>`;
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Length': String(Buffer.byteLength(body)), ...securityHeaders });
    res.end(body);
  }

  function sameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true; // 非浏览器客户端（curl 等）不带 Origin
    try {
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      return new URL(origin).host === String(host);
    } catch {
      return false;
    }
  }

  function serveAdminAsset(res, name) {
    const asset = STATIC_ADMIN[name];
    let buf;
    try {
      buf = fs.readFileSync(path.join(ADMIN_DIR, asset.file));
    } catch {
      return text(res, 404, 'Not Found');
    }
    res.writeHead(200, {
      'Content-Type': asset.type,
      'Content-Length': String(buf.length),
      'Cache-Control': 'no-cache',
      'X-Robots-Tag': 'noindex, nofollow',
      ...securityHeaders,
    });
    res.end(buf);
    return undefined;
  }

  function matches(pathname) {
    if (!enabled) return false;
    return STATIC_ADMIN[pathname] !== undefined || pathname.startsWith('/api/admin/');
  }

  async function handle(req, res, url) {
    const pathname = url.pathname;

    /* ---------- 页面与静态资源 ---------- */
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (STATIC_ADMIN[pathname]) {
        if (req.method === 'HEAD') {
          res.writeHead(200, { 'Content-Type': STATIC_ADMIN[pathname].type, 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex, nofollow', ...securityHeaders });
          return res.end();
        }
        return serveAdminAsset(res, pathname);
      }
    }

    if (!pathname.startsWith('/api/admin/')) return text(res, 404, 'Not Found');

    /* ---------- 以下都是 /api/admin/* ---------- */
    if (!(req.method === 'GET' || req.method === 'HEAD') && !sameOrigin(req)) {
      return json(res, 403, { error: '跨站请求被拒绝' });
    }
    if (!['GET', 'HEAD', 'POST', 'PUT', 'DELETE'].includes(req.method)) {
      return json(res, 405, { error: '不支持的请求方法' });
    }

    try {
      /* ---- GitHub OAuth 登录：跳转 → 回调 ---- */
      if (pathname === '/api/admin/oauth/start' && (req.method === 'GET' || req.method === 'HEAD')) {
        if (!oauthEnabled) return json(res, 404, { error: '没有配置 GitHub OAuth（GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET）' });
        const state = crypto.randomBytes(16).toString('hex');
        const redirectUri = `${baseUrl(req)}/api/admin/oauth/callback`;
        res.setHeader('Set-Cookie', cookieHeader(req, state, 600, { name: 'sp_oauth_state', path: '/api/admin', sameSite: 'Lax' }));
        const authUrl = new URL('https://github.com/login/oauth/authorize');
        authUrl.searchParams.set('client_id', cfg.clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('scope', 'public_repo');
        authUrl.searchParams.set('state', state);
        res.writeHead(302, { Location: authUrl.toString(), 'Cache-Control': 'no-store', ...securityHeaders });
        return res.end();
      }

      if (pathname === '/api/admin/oauth/callback' && req.method === 'GET') {
        const cookies = parseCookies(req.headers.cookie);
        const stateCookie = cookies['sp_oauth_state'] || '';
        const state = url.searchParams.get('state') || '';
        const code = url.searchParams.get('code') || '';
        const ghErr = url.searchParams.get('error');
        const clearState = cookieHeader(req, '', 0, { name: 'sp_oauth_state', path: '/api/admin', sameSite: 'Lax' });
        if (ghErr) {
          res.setHeader('Set-Cookie', clearState);
          return htmlMessage(res, 400, 'GitHub 授权被取消', '你取消了授权，或 GitHub 拒绝了请求。回到编辑台再试一次即可。');
        }
        if (!oauthEnabled) return htmlMessage(res, 404, '未配置 GitHub 登录', '服务端没有设置 GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET。');
        if (!stateCookie || !state || !safeEqual(state, stateCookie)) {
          res.setHeader('Set-Cookie', clearState);
          return htmlMessage(res, 400, '授权校验失败', '登录状态已过期或不是从本站发起的授权，请回到编辑台重新点「使用 GitHub 登录」。');
        }
        res.setHeader('Set-Cookie', clearState);
        if (!code) return htmlMessage(res, 400, 'GitHub 没有返回授权码', '请回到编辑台重试。');

        const redirectUri = `${baseUrl(req)}/api/admin/oauth/callback`;
        let tokJson = {};
        try {
          const tokRes = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'savepoint-admin' },
            body: JSON.stringify({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code, redirect_uri: redirectUri }),
            signal: AbortSignal.timeout(20000),
          });
          tokJson = await tokRes.json().catch(() => ({}));
        } catch {
          return htmlMessage(res, 502, '连接 GitHub 失败', '换取访问令牌时出错，请稍后再试。');
        }
        const accessToken = typeof tokJson.access_token === 'string' ? tokJson.access_token : '';
        if (!accessToken) {
          const why = String(tokJson.error_description || tokJson.error || '未知错误').replace(/[<>&]/g, '');
          return htmlMessage(res, 400, 'GitHub 没有返回访问令牌', `原因：${why}。请回到编辑台重新登录。`);
        }

        // 只允许站点主人的 GitHub 账号登录
        let login = '';
        try {
          const u = await fetch('https://api.github.com/user', {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'savepoint-admin' },
            signal: AbortSignal.timeout(15000),
          });
          if (u.ok) login = String((await u.json()).login || '');
        } catch {
          /* 下面统一按无权限处理 */
        }
        if (cfg.allowedLogin && login.toLowerCase() !== cfg.allowedLogin.toLowerCase()) {
          return htmlMessage(res, 403, '这个 GitHub 账号没有编辑权限', `当前授权的是「${login || '未知'}」，只允许「${cfg.allowedLogin}」登录编辑台。`);
        }

        const sessionCookie = cookieHeader(req, issueSession(cfg, accessToken), SESSION_TTL);
        res.setHeader('Set-Cookie', [clearState, sessionCookie]);
        res.writeHead(302, { Location: '/admin', 'Cache-Control': 'no-store', ...securityHeaders });
        return res.end();
      }

      /* ---- 登录 / 退出 / 会话 ---- */
      if (pathname === '/api/admin/login' && req.method === 'POST') {
        const ip = clientIp(req);
        const now = Date.now();
        const rec = attempts.get(ip);
        if (rec && rec.count >= 6 && rec.resetAt > now) {
          const wait = Math.ceil((rec.resetAt - now) / 1000);
          return json(res, 429, { error: `尝试次数太多，请 ${wait} 秒后再试` }, { 'Retry-After': String(wait) });
        }
        const body = await readJson(req);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!password || !safeEqual(password, cfg.password)) {
          const fresh = !rec || rec.resetAt <= now ? { count: 0, resetAt: now + 10 * 60 * 1000 } : rec;
          fresh.count += 1;
          attempts.set(ip, fresh);
          return json(res, 401, { error: '密码不对' });
        }
        attempts.delete(ip);
        res.setHeader('Set-Cookie', cookieHeader(req, issueSession(cfg), SESSION_TTL));
        return json(res, 200, { ok: true });
      }

      if (pathname === '/api/admin/logout' && req.method === 'POST') {
        res.setHeader('Set-Cookie', cookieHeader(req, '', 0));
        return json(res, 200, { ok: true });
      }

      if (pathname === '/api/admin/me' && (req.method === 'GET' || req.method === 'HEAD')) {
        const session = parseSession(cfg, req);
        return json(res, 200, {
          enabled: true,
          authed: Boolean(session),
          oauth: oauthEnabled,
          login: cfg.allowedLogin,
          hasToken: Boolean(cfg.token) || oauthEnabled || Boolean(session && session.token),
          repo: cfg.repo,
          branch: cfg.branch,
        });
      }

      /* ---- 之后都需要登录 ---- */
      const session = parseSession(cfg, req);
      if (!session) return json(res, 401, { error: '请先登录' });

      // 优先用登录时拿到的 GitHub 令牌；没有（或用的是密码登录）时退回环境变量 GITHUB_TOKEN
      const acfg = { ...cfg, token: session.token || cfg.token };

      /* ---- 生成 slug ---- */
      if (pathname === '/api/admin/slug' && req.method === 'GET') {
        const title = url.searchParams.get('title') || '';
        const date = url.searchParams.get('date') || '';
        const base = await slugify(title);
        const prefix = validIsoDate(date) ? `${date}-` : '';
        return json(res, 200, { slug: `${prefix}${base}`.replace(/-+$/g, '') });
      }

      /* ---- 列表 ---- */
      if (pathname === '/api/admin/list' && req.method === 'GET') {
        const type = url.searchParams.get('type') || 'posts';
        const items = await listFiles(acfg, type);
        return json(res, 200, { items });
      }

      /* ---- 读取单文件 ---- */
      if (pathname === '/api/admin/file' && req.method === 'GET') {
        const filePath = url.searchParams.get('path') || '';
        if (!FILE_RE.test(filePath)) return json(res, 400, { error: '路径不合法' });
        return json(res, 200, await readFile(acfg, filePath));
      }

      /* ---- 保存（新建或更新） ---- */
      if (pathname === '/api/admin/file' && req.method === 'PUT') {
        const body = await readJson(req);
        const filePath = typeof body.path === 'string' ? body.path.trim() : '';
        if (!FILE_RE.test(filePath)) return json(res, 400, { error: '路径不合法（需要 content/posts|projects|pages/<slug>.md）' });
        if (typeof body.text !== 'string') return json(res, 400, { error: '缺少内容' });
        if (body.sha != null && !/^[0-9a-f]{40}$/.test(String(body.sha))) return json(res, 400, { error: 'sha 格式不对' });
        const result = await saveFile(acfg, {
          path: filePath,
          text: body.text,
          sha: body.sha ? String(body.sha) : undefined,
          message: typeof body.message === 'string' && body.message.trim() ? body.message.trim().slice(0, 120) : undefined,
        });
        return json(res, 200, result);
      }

      /* ---- 删除 ---- */
      if (pathname === '/api/admin/file' && req.method === 'DELETE') {
        const body = await readJson(req);
        const filePath = typeof body.path === 'string' ? body.path.trim() : '';
        if (!FILE_RE.test(filePath)) return json(res, 400, { error: '路径不合法' });
        return json(res, 200, await deleteFile(acfg, { path: filePath, sha: typeof body.sha === 'string' ? body.sha : '' }));
      }

      return json(res, 404, { error: '接口不存在' });
    } catch (err) {
      if (err instanceof AdminError) return json(res, err.status, { error: err.message });
      if (err && err.status) return json(res, err.status, { error: err.message });
      console.error('[admin]', err);
      return json(res, 500, { error: '服务器出错了，请稍后再试' });
    }
  }

  return { enabled, matches, handle, config: { repo: cfg.repo, branch: cfg.branch } };
}
