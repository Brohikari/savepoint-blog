// 存档点 · 运行时服务器
// 只做两件事：把 dist/ 里已经预渲染、预压缩好的静态文件发出去；
// 以及在设置了 ADMIN_PASSWORD 时，把 /admin 编辑台的请求交给 admin-server.mjs。
// 监听 0.0.0.0:$PORT（Altare App Hosting 的要求），提供 /health 供健康检查。

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdmin } from './admin-server.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(process.env.DIST_DIR || path.join(ROOT, 'dist'));
const PORT = Number(process.env.PORT) || 4321;
const HOST = process.env.HOST || '0.0.0.0';
const STARTED_AT = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
};

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.mjs', '.json', '.xml', '.txt', '.svg', '.webmanifest']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

function mimeOf(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

// 编辑台：只有设置了 ADMIN_PASSWORD 才会启用 /admin 与 /api/admin/*
const admin = createAdmin({ env: process.env, securityHeaders: SECURITY_HEADERS });

function cacheControl(urlPath) {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (urlPath.startsWith('/media/') || urlPath === '/favicon.svg') return 'public, max-age=86400';
  if (urlPath.startsWith('/fonts/')) return 'public, max-age=31536000, immutable';
  if (['/feed.xml', '/sitemap.xml', '/search.json', '/robots.txt'].includes(urlPath)) return 'public, max-age=600';
  return 'no-cache';
}

function pickEncoding(req, file) {
  const ext = path.extname(file).toLowerCase();
  if (!COMPRESSIBLE.has(ext)) return null;
  const accept = String(req.headers['accept-encoding'] || '');
  if (/\bbr\b/.test(accept) && fs.existsSync(`${file}.br`)) return { file: `${file}.br`, encoding: 'br' };
  if (/\bgzip\b/.test(accept) && fs.existsSync(`${file}.gz`)) return { file: `${file}.gz`, encoding: 'gzip' };
  return null;
}

function send(req, res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS, ...headers });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function redirect(res, location) {
  res.writeHead(308, { Location: location, 'Content-Length': '0', ...SECURITY_HEADERS });
  res.end();
}

function serveFile(req, res, file, urlPath, status = 200) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return send(req, res, 404, 'Not Found');
  }
  if (!stat.isFile()) return send(req, res, 404, 'Not Found');

  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    ...SECURITY_HEADERS,
    'Cache-Control': status === 200 ? cacheControl(urlPath) : 'no-cache',
    ETag: etag,
    'Last-Modified': stat.mtime.toUTCString(),
  };

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }

  const ext = path.extname(file).toLowerCase();
  const compressed = status === 200 ? pickEncoding(req, file) : null;
  const target = compressed ? compressed.file : file;
  const targetStat = compressed ? fs.statSync(target) : stat;
  const type = mimeOf(file);

  headers['Content-Type'] = type;
  headers['Content-Length'] = String(targetStat.size);
  if (COMPRESSIBLE.has(ext)) headers.Vary = 'Accept-Encoding';
  if (compressed) headers['Content-Encoding'] = compressed.encoding;

  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();

  const stream = fs.createReadStream(target);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  return undefined;
}

function resolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return { error: 400 };
  }
  if (decoded.includes('\0')) return { error: 400 };
  const segments = decoded.split('/');
  if (segments.some((s) => s === '..')) return { error: 400 };

  const trailing = decoded.endsWith('/');
  const rel = decoded.replace(/^\/+/, '');
  const abs = path.resolve(DIST, rel);
  if (abs !== DIST && !abs.startsWith(DIST + path.sep)) return { error: 400 };

  let stat = null;
  try {
    stat = fs.statSync(abs);
  } catch {
    stat = null;
  }

  if (trailing) {
    if (stat && stat.isDirectory()) {
      const index = path.join(abs, 'index.html');
      if (fs.existsSync(index)) return { file: index };
    }
    return { notFound: true };
  }

  if (stat && stat.isFile()) return { file: abs };
  if (stat && stat.isDirectory()) return { redirect: `${urlPath}/` };

  // 允许 /about 这类不带斜杠的目录地址与 /index.html
  const dirIndex = path.join(abs, 'index.html');
  if (fs.existsSync(dirIndex)) return { redirect: `${urlPath}/` };

  return { notFound: true };
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    return send(req, res, 400, 'Bad Request');
  }
  const pathname = url.pathname;

  // 编辑台（/admin、/api/admin/*）：未启用时直接落到下面的静态处理（404）
  if (admin.matches(pathname)) {
    admin.handle(req, res, url);
    return undefined;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(req, res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
  }

  if (pathname === '/health') {
    const body = JSON.stringify({
      status: 'ok',
      uptime: Math.round((Date.now() - STARTED_AT) / 1000),
      now: new Date().toISOString(),
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(Buffer.byteLength(body)),
      ...SECURITY_HEADERS,
    });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }

  const resolved = resolvePath(pathname);
  if (resolved.error) return send(req, res, resolved.error, resolved.error === 400 ? 'Bad Request' : 'Error');
  if (resolved.redirect) return redirect(res, resolved.redirect + url.search);
  if (resolved.file) return serveFile(req, res, resolved.file, pathname, 200);

  // 404：返回预渲染的 404 页面
  const notFoundPage = path.join(DIST, '404.html');
  if (fs.existsSync(notFoundPage)) return serveFile(req, res, notFoundPage, '/404.html', 404);
  return send(req, res, 404, 'Not Found');
});

let started = false;
export function start() {
  if (started) return server;
  started = true;
  server.listen(PORT, HOST, () => {
    console.log(`存档点已启动  http://localhost:${PORT}  (dist: ${DIST})`);
  });
  server.on('error', (err) => {
    console.error(`服务器启动失败：${err.message}`);
    process.exitCode = 1;
  });
  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return server;
}

export { server };
start();
