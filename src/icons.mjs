// 站内用到的全部 SVG 图标（内联、24 网格、描边跟随 currentColor）。
// 不用图标字体或外链，少一个请求，也少一份字体体积。

const wrap = (body, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${extra}>${body}</svg>`;

export const icons = {
  // 品牌标：方印里的一段「年表」——一条线，一个存档点
  mark: `<svg class="brand__mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="2" width="20" height="20" rx="5.5" fill="currentColor"/><path class="brand__mark-line" d="M6 12h5.2" fill="none" stroke-width="2" stroke-linecap="round"/><circle class="brand__mark-dot" cx="15.4" cy="12" r="2.3"/></svg>`,

  search: wrap('<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>'),

  moon: wrap('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>'),

  sun: wrap(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'
  ),

  rss: wrap('<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4.5A15.5 15.5 0 0 1 19.5 20"/><circle cx="5.25" cy="18.75" r="1.25" fill="currentColor" stroke="none"/>'),

  external: wrap('<path d="M7 17 17 7"/><path d="M9 7h8v8"/>'),

  repo: wrap('<circle cx="6" cy="18" r="2.5"/><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M6 8.5v7"/><path d="M18 8.5a9 9 0 0 1-9 9"/>'),

  site: wrap(
    '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5s1.2-6.2 3.6-8.5Z"/>'
  ),

  doc: wrap(
    '<path d="M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13.5 3.5V9H19"/><path d="M8.5 13h7M8.5 16.5h4.5"/>'
  ),

  file: wrap(
    '<path d="M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13.5 3.5V9H19"/>'
  ),

  image: wrap(
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.75" cy="9.25" r="1.5"/><path d="m20.5 15.5-4.6-4.3-8.4 8.3"/>'
  ),

  data: wrap(
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>'
  ),

  note: wrap('<path d="M12 20h8.5"/><path d="M16.6 3.6a2.1 2.1 0 0 1 3 3L7.5 18.7 3.5 20l1.3-4Z"/>'),

  info: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6h.01"/>'),
};

/** 留存物种类 → [图标, 中文名] */
export const artifactKinds = {
  repo: ['repo', '代码仓库'],
  site: ['site', '线上地址'],
  doc: ['doc', '文档'],
  file: ['file', '文件'],
  image: ['image', '图像'],
  data: ['data', '数据'],
  note: ['note', '心得'],
};
