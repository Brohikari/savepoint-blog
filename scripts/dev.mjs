// 本地开发：构建 → 启动服务器 → 监听 content/、src/、public/ 的变化并自动重建。
// 改 server.mjs 或 site.config.mjs 的部分字段后需要重启本命令。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.PORT) process.env.PORT = '4321';

try {
  build();
} catch (err) {
  console.error(`✗ ${err.message}`);
}

await import('../server.mjs');

let timer = null;
const schedule = (reason) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      console.log(`↻ 检测到变化（${reason}），重新构建…`);
      build();
    } catch (err) {
      console.error(`✗ ${err.message}`);
    }
  }, 160);
};

for (const dir of ['content', 'src', 'public']) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  fs.watch(abs, { recursive: true }, (_event, file) => {
    if (!file) return;
    const name = String(file);
    // node_modules / dist 的抖动不算；只关心内容与模板、样式、脚本
    if (name.includes('node_modules') || name.startsWith('dist')) return;
    schedule(`${dir}/${name}`);
  });
}

console.log('开发模式：修改 content/、src/、public/ 会自动重建；Ctrl+C 退出。');
