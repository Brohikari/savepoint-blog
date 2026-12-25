// 全部页面的 HTML 模板：纯字符串拼接，零运行时依赖。
// 所有动态文本都经过 esc()；结构先定外壳与区域，再填内容（frame-first）。

import { icons, artifactKinds } from '../icons.mjs';
import { esc, formatCN, formatDot, formatShort, weekdayCN, KINDS, dayNumber } from '../../scripts/lib/content.mjs';

/* 让 html 里的 <svg> 带上类名 */
const svgClass = (svg, cls) => svg.replace('<svg ', `<svg class="${cls}" `);

/* ---------------- 通用片段 ---------------- */

function isActive(navHref, urlPath) {
  if (navHref === '/') return urlPath === '/';
  return urlPath === navHref || urlPath.startsWith(navHref);
}

function layout(ctx, { title, description, urlPath, main, bodyClass = '', ogType = 'website', published, modified }) {
  const { site, assets, today } = ctx;
  const base = site.url.replace(/\/+$/, '');
  const canonical = `${base}${urlPath}`;
  const fullTitle = title ? `${title} · ${site.title}` : `${site.title} · ${site.tagline}`;
  const desc = description || site.description;

  const nav = site.nav
    .map((item) => {
      const current = isActive(item.href, urlPath) ? ' aria-current="page"' : '';
      const cls = item.href === '/' ? 'site-nav__link' : 'site-nav__link';
      return `<a class="${cls}" href="${item.href}"${current}>${esc(item.label)}</a>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${esc(site.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="author" content="${esc(site.author)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:site_name" content="${esc(site.title)}">
<meta property="og:title" content="${esc(title || site.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="zh_CN">
${published ? `<meta property="article:published_time" content="${esc(published)}">` : ''}${modified ? `\n<meta property="article:modified_time" content="${esc(modified)}">` : ''}
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#e7ece6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1513" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)} · RSS" href="/feed.xml">
<link rel="preload" href="${assets.font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${assets.css}">
<script src="${assets.themeInit}"></script>
<script src="${assets.client}" defer></script>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<a class="skip-link" href="#main">跳到正文</a>
<header class="site-header">
  <div class="wrap site-header__inner">
    <a class="brand" href="/" aria-label="${esc(site.title)} 首页">
      ${icons.mark}
      <span class="brand__name">${esc(site.title)}</span>
      <span class="brand__en" lang="en">${esc(site.titleEn)}</span>
    </a>
    <nav class="site-nav" aria-label="主导航">${nav}</nav>
    <div class="header-actions">
      <a class="icon-btn" href="/log/" data-search-open aria-label="搜索站内内容（Ctrl+K）" title="搜索（Ctrl+K）">${icons.search}<span class="icon-btn__label">搜索</span><kbd>Ctrl K</kbd></a>
      <button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="深色模式" aria-pressed="false" title="切换到深色模式">${svgClass(icons.moon, 'theme-toggle__moon')}${svgClass(icons.sun, 'theme-toggle__sun')}</button>
    </div>
  </div>
</header>
<main id="main">
${main}
</main>
<footer class="site-footer">
  <div class="wrap">
    <div class="site-footer__inner">
      <div>
        <p class="site-footer__title">${icons.mark}${esc(site.title)}</p>
        <p class="site-footer__blurb">${esc(site.description)} 每一篇都是仓库里的 Markdown 文件；页面在构建时生成，运行时只负责把压缩好的静态文件发出去。</p>
      </div>
      <div>
        <h2 class="site-footer__heading">逛逛</h2>
        <ul>
          <li><a href="/">首页</a></li>
          <li><a href="/projects/">项目</a></li>
          <li><a href="/log/">过程记录</a></li>
          <li><a href="/tags/">标签</a></li>
        </ul>
      </div>
      <div>
        <h2 class="site-footer__heading">订阅与说明</h2>
        <ul>
          <li><a href="/feed.xml">RSS 订阅</a></li>
          <li><a href="/sitemap.xml">站点地图</a></li>
          <li><a href="/about/">关于这个站点</a></li>
        </ul>
      </div>
    </div>
    <div class="site-footer__bottom">
      <span>© ${ctx.year} ${esc(site.title)} · ${esc(site.author)}</span>
      <span>静态生成 · 无追踪脚本 · 承载于 Altare Always Free</span>
    </div>
  </div>
</footer>
<dialog class="search-dialog" id="search-dialog" aria-label="站内搜索">
  <div class="search__bar">
    ${icons.search}
    <input class="search__input" type="search" placeholder="搜索项目、记录、标签…" autocomplete="off" spellcheck="false" aria-label="搜索关键词">
    <kbd class="search__esc">Esc</kbd>
  </div>
  <ul class="search__results" role="listbox" aria-label="搜索结果"></ul>
  <p class="search__hint">输入关键词 · ↑ ↓ 选择 · 回车打开</p>
</dialog>
</body>
</html>
`;
}

function crumbs(items) {
  const lis = items
    .map((item, i) =>
      i === items.length - 1
        ? `<li aria-current="page">${esc(item.label)}</li>`
        : `<li><a href="${item.href}">${esc(item.label)}</a></li>`
    )
    .join('');
  return `<nav class="crumbs" aria-label="面包屑"><ol>${lis}</ol></nav>`;
}

const tagList = (tags) =>
  `<ul class="tags">${tags.map((t) => `<li><a class="tag" href="/log/?tag=${encodeURIComponent(t)}">${esc(t)}</a></li>`).join('')}</ul>`;

const tagSpans = (tags) =>
  `<ul class="tags">${tags.map((t) => `<li><span class="tag">${esc(t)}</span></li>`).join('')}</ul>`;

const statusBadge = (project) =>
  `<span class="status ${project.statusMeta.tone}"><span class="status__sym" aria-hidden="true">${project.statusMeta.symbol}</span>${esc(project.status)}</span>`;

const sampleNote = (relPath, what) =>
  `<aside class="sample-note">${icons.info}<p><strong>这是一条示例内容</strong>，用来说明「${esc(what)}」可以怎么写。编辑 <code>${esc(relPath)}</code> 换成你自己的，或者直接删掉这个文件。</p></aside>`;

/* ---------------- 首页 · 项目年表 ---------------- */

function chrono(ctx, projects) {
  const { site, today } = ctx;
  const year = Number(site.chartYear) || Number(today.slice(0, 4));
  const yearStart = dayNumber(`${year}-01-01`);
  const yearEnd = dayNumber(`${year}-12-31`);
  const span = yearEnd - yearStart + 1;

  const inYear = projects
    .filter((p) => dayNumber(p.endDate) >= yearStart && dayNumber(p.started) <= yearEnd)
    .sort((a, b) => (a.started === b.started ? a.title.localeCompare(b.title) : a.started < b.started ? -1 : 1));

  if (!inYear.length) {
    return `<div class="empty" data-visible><p class="empty__title">${year} 年还没有项目</p><p>新建一个项目后，它的生命期会出现在这张年表上。</p></div>`;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const todayDay = dayNumber(today);
  const todayInYear = todayDay >= yearStart && todayDay <= yearEnd;
  const nowFrac = clamp((todayDay + 0.5 - yearStart) / span, 0, 1);

  const months = Array.from({ length: 12 }, (_, i) => `<span>${i + 1}月</span>`).join('');

  const rows = inYear
    .map((p) => {
      const sDay = clamp(dayNumber(p.started), yearStart, yearEnd + 1);
      const eDay = clamp(dayNumber(p.endDate) + 1, yearStart, yearEnd + 1);
      const s = (sDay - yearStart) / span;
      const e = Math.max((eDay - yearStart) / span, s + 0.004);
      const open = p.ongoing && dayNumber(p.endDate) <= yearEnd;
      const dots = p.posts
        .filter((post) => {
          const d = dayNumber(post.date);
          return d >= yearStart && d <= yearEnd;
        })
        .map((post) => {
          const pos = clamp((dayNumber(post.date) + 0.5 - yearStart) / span, s + 0.006, e - 0.006);
          const tip = `${formatShort(post.date)} · ${post.title}`;
          const flip = pos > 0.88 ? ' chrono__dot--flip' : '';
          return `<a class="chrono__dot${flip}" style="--p:${pos.toFixed(5)}" href="${post.url}" data-tip="${esc(tip)}" aria-label="${esc(`${formatCN(post.date)}，${post.title}`)}"></a>`;
        })
        .join('');

      const spanText = `${formatDot(p.started, true)} — ${p.ongoing ? '至今' : formatDot(p.endDate, true)}`;
      return `<div class="chrono__row ${p.statusMeta.tone}">
        <a class="chrono__name" href="${p.url}">
          <span class="chrono__name-text">${esc(p.title)}</span>
          <span class="chrono__name-meta">${spanText} · ${p.posts.length} 篇</span>
        </a>
        <div class="chrono__track">
          <a class="chrono__bar${open ? ' chrono__bar--open' : ''}" style="--s:${s.toFixed(5)};--e:${e.toFixed(5)}" href="${p.url}" tabindex="-1" aria-hidden="true"></a>
          ${dots}
        </div>
      </div>`;
    })
    .join('');

  const present = Object.keys(ctx.statuses).filter((name) => inYear.some((p) => p.status === name));
  const legend = present
    .map((name) => {
      const meta = ctx.statuses[name];
      return `<span class="legend-item ${meta.tone}">${esc(name)} ${inYear.filter((p) => p.status === name).length}</span>`;
    })
    .join('');

  return `<figure class="chrono">
  <div class="chrono__scroll" tabindex="0" role="group" aria-label="${year} 年项目年表，可横向滚动">
    <div class="chrono__inner">
      <div class="chrono__head" aria-hidden="true">
        <div class="chrono__corner">项目 ${inYear.length} 个</div>
        <div class="chrono__months">${months}</div>
      </div>
      <div class="chrono__rows">
        ${todayInYear ? `<div class="chrono__now${nowFrac > 0.92 ? ' chrono__now--flip' : ''}" style="--now:${nowFrac.toFixed(5)}" aria-hidden="true"><span>今天</span></div>` : ''}
        ${rows}
      </div>
    </div>
  </div>
  <figcaption class="chrono__caption">
    <span>横条是一个项目的生命期，圆点是当时写下的过程记录；悬停或聚焦圆点看是哪一篇。<span class="chrono__hint">（左右滑动查看全年）</span></span>
    <span class="chrono__legend">${legend}</span>
  </figcaption>
</figure>`;
}

/* ---------------- 项目行 ---------------- */

function projectRow(p, headingTag = 'h3') {
  return `<li data-project-item data-status="${p.statusMeta.key}">
  <article class="p-row">
    <div class="p-row__main">
      <div class="p-row__top">
        ${statusBadge(p)}
        <${headingTag} class="p-row__title"><a href="${p.url}">${esc(p.title)}</a></${headingTag}>
      </div>
      <p class="p-row__summary">${esc(p.summary)}</p>
      ${tagSpans(p.tags)}
    </div>
    <div class="p-row__meta">
      <span class="p-row__span">${formatDot(p.started)} — ${p.ongoing ? '至今' : formatDot(p.endDate)}</span>
      <span>${p.posts.length} 篇过程 · ${p.artifactCount} 件留存 · 历时 ${p.days} 天</span>
    </div>
  </article>
</li>`;
}

/* ---------------- 记录行 ---------------- */

function logItem(post, projectMap, headingTag = 'h3', withTags = true) {
  const project = post.project ? projectMap.get(post.project) : null;
  const day = String(Number(post.date.slice(8, 10)));
  const tags = withTags && post.tags.length ? tagList(post.tags) : '';
  return `<li class="log-item" data-log-item data-project="${post.project || ''}" data-kind="${post.kindMeta.key}" data-year="${post.year}" data-tags="${esc(post.tags.join(' '))}" data-search="${esc([post.title, post.summary, post.kind, project ? project.title : '', post.tags.join(' '), post.date].join(' ').toLowerCase())}">
  <div class="log-item__inner">
    <time class="log-item__date" datetime="${post.date}"><span class="log-item__day">${day}</span><span class="log-item__weekday">${weekdayCN(post.date)}</span></time>
    <div class="log-item__body">
      <div class="log-item__kicker">
        <span class="kind ${post.kindMeta.tone}">${esc(post.kind)}</span>
        ${project ? `<a class="log-item__project" href="${project.url}">${esc(project.title)}</a>` : '<span>独立记录</span>'}
      </div>
      <${headingTag} class="log-item__title"><a href="${post.url}">${esc(post.title)}</a></${headingTag}>
      <p class="log-item__summary">${esc(post.summary)}</p>
      <div class="log-item__meta">
        <span>约 ${post.minutes} 分钟</span>
        ${tags}
      </div>
    </div>
  </div>
</li>`;
}

/* ---------------- 首页 ---------------- */

export function renderHome(ctx) {
  const { site, projects, posts, today } = ctx;
  const projectMap = new Map(projects.map((p) => [p.slug, p]));
  const artifactTotal = projects.reduce((n, p) => n + p.artifactCount, 0);
  const active = projects
    .filter((p) => p.statusMeta.key === 'active')
    .sort((a, b) => (a.started < b.started ? 1 : -1));
  const latest = [posts[0] ? posts[0].date : null, ...projects.map((p) => p.updated), today].filter(Boolean).sort().pop();
  const recent = posts.slice(0, site.recentCount || 5);

  const activeSection = active.length
    ? `<section class="section" aria-labelledby="sec-active">
  <div class="section__head">
    <h2 class="section__title" id="sec-active">在做的项目 <span class="section__count">${active.length}</span></h2>
    <a class="section__more" href="/projects/">全部 ${projects.length} 个项目</a>
  </div>
  <ul class="rowlist">${active.map((p) => projectRow(p, 'h3')).join('')}</ul>
</section>`
    : '';

  const main = `<div class="wrap">
  <section class="hero" aria-labelledby="hero-title">
    <div>
      <h1 class="hero__title" id="hero-title">把做过的事，<br>连同过程一起留下来。</h1>
      <p class="hero__lead">这里是${esc(site.title)}，我的项目档案。每个项目留下两样东西：<strong>留存</strong>是最后拿到手的成果，<strong>过程</strong>是一路走来的原始记录。放在一起，才算完整。</p>
      <dl class="hero__stats">
        <div class="hero__stat"><dt>个项目</dt><dd>${projects.length}</dd></div>
        <div class="hero__stat"><dt>篇过程记录</dt><dd>${posts.length}</dd></div>
        <div class="hero__stat"><dt>件留存物</dt><dd>${artifactTotal}</dd></div>
        <div class="hero__stat hero__stat--date"><dt>最近更新</dt><dd>${formatShort(latest)}</dd></div>
      </dl>
    </div>
    <div class="hero__seal" aria-hidden="true">存</div>
  </section>

  <section class="section" aria-labelledby="sec-chrono">
    <div class="section__head">
      <h2 class="section__title" id="sec-chrono">项目年表 <span class="section__count">${Number(site.chartYear) || today.slice(0, 4)}</span></h2>
    </div>
    ${chrono(ctx, projects)}
  </section>

  ${activeSection}

  <section class="section" aria-labelledby="sec-recent">
    <div class="section__head">
      <h2 class="section__title" id="sec-recent">最近的过程记录 <span class="section__count">${recent.length} / ${posts.length}</span></h2>
      <a class="section__more" href="/log/">全部记录</a>
    </div>
    <ol class="log-list">${recent.map((p) => logItem(p, projectMap, 'h3')).join('')}</ol>
  </section>
</div>`;

  return layout(ctx, { title: '', description: site.description, urlPath: '/', main, bodyClass: 'home' });
}

/* ---------------- 项目索引 ---------------- */

export function renderProjects(ctx) {
  const { projects, statuses, posts } = ctx;
  const projectMap = new Map(projects.map((p) => [p.slug, p]));
  const sorted = [...projects].sort((a, b) => {
    const s = a.statusMeta.order - b.statusMeta.order;
    if (s !== 0) return s;
    return a.started < b.started ? 1 : a.started > b.started ? -1 : 0;
  });
  const counts = {};
  for (const p of projects) counts[p.statusMeta.key] = (counts[p.statusMeta.key] || 0) + 1;

  const chips = [
    `<button class="chip" type="button" data-value="all" aria-pressed="true">全部<span class="chip__count">${projects.length}</span></button>`,
    ...Object.keys(statuses)
      .filter((name) => counts[statuses[name].key])
      .map((name) => {
        const meta = statuses[name];
        return `<button class="chip" type="button" data-value="${meta.key}" aria-pressed="false">${esc(name)}<span class="chip__count">${counts[meta.key]}</span></button>`;
      }),
  ].join('');

  const main = `<div class="wrap page">
  <header class="page-head">
    <h1 class="page-head__title">项目</h1>
    <p class="page-head__lead">每个项目占一页：最后留下了什么，是「留存」；一路是怎么走过来的，是「过程」。共 ${projects.length} 个项目、${posts.length} 篇过程记录。</p>
  </header>
  <div class="filter-bar" data-project-filter role="group" aria-label="按状态筛选项目">
    <div class="chip-group"><span class="chip-group__label">状态</span>${chips}</div>
  </div>
  <ul class="rowlist">${sorted.map((p) => projectRow(p, 'h2')).join('')}</ul>
  <div class="empty" data-project-empty><p class="empty__title">这个状态下还没有项目</p><p>换一个状态看看，或者先建一个新项目。</p></div>
</div>`;

  return layout(ctx, {
    title: '项目',
    description: '全部项目：每个项目一页，包含留存物清单与按时间排列的过程记录。',
    urlPath: '/projects/',
    main,
  });
}

/* ---------------- 项目详情 ---------------- */

function artifactItem(a) {
  const [iconName, label] = artifactKinds[a.kind] || artifactKinds.file;
  const external = /^https?:\/\//i.test(a.url);
  const titleInner = a.url
    ? `<a href="${esc(a.url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(a.title)}${external ? icons.external : ''}</a>`
    : esc(a.title);
  return `<li class="artifact">
  <span class="artifact__icon" aria-hidden="true">${icons[iconName]}</span>
  <div>
    <p class="artifact__kicker">${esc(label)}</p>
    <h3 class="artifact__title">${titleInner}</h3>
    ${a.note ? `<p class="artifact__note">${esc(a.note)}</p>` : ''}
    ${a.path ? `<p class="artifact__path">${esc(a.path)}</p>` : ''}
  </div>
</li>`;
}

function timelineItem(post) {
  return `<li class="timeline__item">
  <div class="timeline__date"><time datetime="${post.date}">${formatDot(post.date)}</time><span class="kind ${post.kindMeta.tone}">${esc(post.kind)}</span></div>
  <h3 class="timeline__title"><a href="${post.url}">${esc(post.title)}</a></h3>
  <p class="timeline__summary">${esc(post.summary)}</p>
  <div class="timeline__meta"><span>约 ${post.minutes} 分钟</span><a class="timeline__read" href="${post.url}" aria-label="阅读《${esc(post.title)}》">读这一篇</a></div>
</li>`;
}

export function renderProject(ctx, project) {
  const { site } = ctx;
  const links = project.links.length
    ? `<div><dt>相关链接</dt><dd>${project.links
        .map((l) => `<a class="link" href="${esc(l.url)}"${/^https?:/i.test(l.url) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(l.label)}</a>`)
        .join('、')}</dd></div>`
    : '';

  const artifacts = project.artifacts.length
    ? `<ul class="artifacts">${project.artifacts.map(artifactItem).join('')}</ul>`
    : `<div class="empty" data-visible><p class="empty__title">还没有登记留存物</p><p>在项目的 front matter 里加上 <code>artifacts:</code>，把最后拿到手的东西列出来。</p></div>`;

  const timeline = project.posts.length
    ? `<ol class="timeline">${project.posts.map(timelineItem).join('')}</ol>`
    : `<div class="empty" data-visible><p class="empty__title">还没有过程记录</p><p>运行 <code>npm run new -- post "标题" --project ${esc(project.slug)}</code> 写下第一篇。</p></div>`;

  const main = `<div class="wrap page">
  ${crumbs([
    { label: '首页', href: '/' },
    { label: '项目', href: '/projects/' },
    { label: project.title },
  ])}
  <header class="page-head">
    <div class="page-head__meta">
      ${statusBadge(project)}
      ${tagSpans(project.tags)}
    </div>
    <h1 class="page-head__title">${esc(project.title)}</h1>
    <p class="page-head__lead">${esc(project.summary)}</p>
    <dl class="facts">
      <div><dt>起止</dt><dd>${formatDot(project.started)} — ${project.ongoing ? '至今' : formatDot(project.endDate)}</dd></div>
      <div><dt>历时</dt><dd>${project.days} 天</dd></div>
      <div><dt>过程记录</dt><dd>${project.posts.length} 篇</dd></div>
      <div><dt>留存物</dt><dd>${project.artifactCount} 件</dd></div>
      ${links}
    </dl>
  </header>

  <section class="detail-section" aria-labelledby="sec-retain">
    <div class="section__head">
      <h2 class="section__title" id="sec-retain">留存 <span class="section__count">最后拿到了什么</span></h2>
    </div>
    ${project.outcomeHtml ? `<p class="outcome">${project.outcomeHtml}</p>` : ''}
    ${project.bodyHtml ? `<div class="prose">${project.bodyHtml}</div>` : ''}
    ${artifacts}
  </section>

  <section class="detail-section" aria-labelledby="sec-process">
    <div class="section__head">
      <h2 class="section__title" id="sec-process">过程 <span class="section__count">${project.posts.length} 篇记录，按时间顺序</span></h2>
    </div>
    ${timeline}
  </section>

  ${project.sample ? sampleNote(`content/projects/${project.slug}.md`, '项目档案') : ''}
</div>`;

  return layout(ctx, {
    title: project.title,
    description: project.summary,
    urlPath: project.url,
    main,
    ogType: 'article',
  });
}

/* ---------------- 过程记录索引 ---------------- */

export function renderLog(ctx) {
  const { posts, projects } = ctx;
  const projectMap = new Map(projects.map((p) => [p.slug, p]));

  const countBy = (fn) => {
    const m = new Map();
    for (const p of posts) {
      for (const k of fn(p)) m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const projectCounts = countBy((p) => (p.project ? [p.project] : []));
  const kindCounts = countBy((p) => [p.kindMeta.key]);
  const tagCounts = countBy((p) => p.tags);
  const yearCounts = countBy((p) => [String(p.year)]);

  const chip = (group, value, label, count) =>
    `<button class="chip" type="button" data-value="${esc(value)}" aria-pressed="${value === 'all' ? 'true' : 'false'}">${esc(label)}<span class="chip__count">${count}</span></button>`;

  const groups = [];

  groups.push(
    `<div class="chip-group" data-chip-group="project"><span class="chip-group__label">项目</span>${chip('project', 'all', '全部', posts.length)}${projects
      .filter((p) => projectCounts.get(p.slug))
      .map((p) => chip('project', p.slug, p.title, projectCounts.get(p.slug)))
      .join('')}</div>`
  );

  groups.push(
    `<div class="chip-group" data-chip-group="kind"><span class="chip-group__label">类型</span>${chip('kind', 'all', '全部', posts.length)}${Object.keys(KINDS)
      .filter((name) => kindCounts.get(KINDS[name].key))
      .map((name) => chip('kind', KINDS[name].key, name, kindCounts.get(KINDS[name].key)))
      .join('')}</div>`
  );

  if (tagCounts.size) {
    groups.push(
      `<div class="chip-group" data-chip-group="tag"><span class="chip-group__label">标签</span>${chip('tag', 'all', '全部', posts.length)}${[...tagCounts.keys()]
        .sort((a, b) => tagCounts.get(b) - tagCounts.get(a) || a.localeCompare(b))
        .map((t) => chip('tag', t, t, tagCounts.get(t)))
        .join('')}</div>`
    );
  }

  const years = [...yearCounts.keys()].sort().reverse();
  if (years.length > 1) {
    groups.push(
      `<div class="chip-group" data-chip-group="year"><span class="chip-group__label">年份</span>${chip('year', 'all', '全部', posts.length)}${years
        .map((y) => chip('year', y, `${y} 年`, yearCounts.get(y)))
        .join('')}</div>`
    );
  }

  // 按月份分组（posts 已按日期倒序）
  const monthGroups = [];
  for (const post of posts) {
    const key = post.date.slice(0, 7);
    let g = monthGroups[monthGroups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: `${post.date.slice(0, 4)}年${Number(post.date.slice(5, 7))}月`, items: [] };
      monthGroups.push(g);
    }
    g.items.push(post);
  }

  const listHtml = monthGroups.length
    ? monthGroups
        .map(
          (g) =>
            `<section class="log-group" data-log-group><h2 class="log-month">${esc(g.label)}<span class="section__count">${g.items.length} 篇</span></h2><ol class="log-list">${g.items
              .map((p) => logItem(p, projectMap, 'h3'))
              .join('')}</ol></section>`
        )
        .join('')
    : `<div class="empty" data-visible><p class="empty__title">还没有过程记录</p><p>运行 <code>npm run new -- post "标题"</code> 写下第一篇。</p></div>`;

  const main = `<div class="wrap page">
  <header class="page-head">
    <h1 class="page-head__title">过程记录</h1>
    <p class="page-head__lead">共 ${posts.length} 篇，按时间倒序。可以按项目、类型、标签筛选，也可以直接搜关键词。过程比结果更耐看。</p>
  </header>
  <div class="filters" data-log-filter>
    <div class="filters__row">
      ${groups.join('')}
    </div>
    <div class="filters__row">
      <label class="filters__search">${icons.search}<input type="search" data-filter-search placeholder="在这 ${posts.length} 篇里搜标题、摘要或标签…" aria-label="在结果中搜索" autocomplete="off" spellcheck="false"></label>
      <span class="filters__status" data-filter-status aria-live="polite">显示 ${posts.length} / ${posts.length} 篇</span>
    </div>
  </div>
  ${listHtml}
  <div class="empty" data-log-empty><p class="empty__title">没有符合条件的记录</p><p>换一个筛选条件，或者清空关键词再试试。</p></div>
</div>`;

  return layout(ctx, {
    title: '过程记录',
    description: '全部过程记录：按时间倒序，可按项目、类型、标签与关键词筛选。',
    urlPath: '/log/',
    main,
  });
}

/* ---------------- 过程记录详情 ---------------- */

function tocHtml(toc) {
  if (!toc || toc.length < 2) return '';
  return `<nav class="toc" aria-label="本篇目录"><p class="toc__title">本篇目录</p><ol>${toc
    .map((h) => `<li><a href="#${encodeURIComponent(h.id)}" data-level="${h.level}">${esc(h.text)}</a></li>`)
    .join('')}</ol></nav>`;
}

function contextCard(post, project) {
  const idx = project.posts.findIndex((p) => p.slug === post.slug);
  const total = project.posts.length;
  return `<div class="context-card">
  <span class="context-card__label">所属项目</span>
  <p class="context-card__title"><a href="${project.url}">${esc(project.title)}</a></p>
  <p class="context-card__progress">这是该项目的第 ${idx + 1} / ${total} 篇过程记录，项目${project.ongoing ? '仍在进行中' : `状态为「${esc(project.status)}」`}。</p>
  <div class="progress-dots" aria-hidden="true">${project.posts.map((_, i) => `<span${i === idx ? ' data-current' : ''}></span>`).join('')}</div>
  <a class="context-card__link" href="${project.url}">查看留存与完整时间线</a>
</div>`;
}

export function renderPost(ctx, post, newer, older) {
  const project = post.project ? ctx.projects.find((p) => p.slug === post.project) : null;

  const breadcrumbItems = [
    { label: '首页', href: '/' },
    { label: '记录', href: '/log/' },
  ];
  if (project) breadcrumbItems.push({ label: project.title, href: project.url });
  breadcrumbItems.push({ label: post.title });

  const navItems = [
    newer
      ? `<a class="post-nav__item post-nav__item--prev" href="${newer.url}"><span class="post-nav__label">较新的一篇</span><span class="post-nav__title">${esc(newer.title)}</span></a>`
      : '',
    older
      ? `<a class="post-nav__item post-nav__item--next" href="${older.url}"><span class="post-nav__label">较早的一篇</span><span class="post-nav__title">${esc(older.title)}</span></a>`
      : '',
  ].join('');

  const main = `<div class="wrap page">
  ${crumbs(breadcrumbItems)}
  <div class="article-layout">
    <article class="article">
      <header class="article__head">
        <div class="page-head__meta">
          <span class="kind ${post.kindMeta.tone}">${esc(post.kind)}</span>
          ${post.sample ? '<span class="tag">示例内容</span>' : ''}
        </div>
        <h1 class="article__title">${esc(post.title)}</h1>
        <div class="article__meta">
          <time datetime="${post.date}">${formatCN(post.date)} ${weekdayCN(post.date)}</time>
          ${post.updated && post.updated !== post.date ? `<span>修订于 ${formatCN(post.updated)}</span>` : ''}
          <span>约 ${post.minutes} 分钟 · ${post.words} 字</span>
          ${project ? `<span>所属项目：<a href="${project.url}">${esc(project.title)}</a></span>` : ''}
        </div>
      </header>
      <div class="prose">${post.html}</div>
      ${post.tags.length || project ? `<footer class="article__foot">${post.tags.length ? `<div class="log-item__meta"><span>标签</span>${tagList(post.tags)}</div>` : ''}</footer>` : ''}
      ${post.sample ? sampleNote(`content/posts/${post.slug}.md`, '过程记录') : ''}
    </article>
    <aside class="article-aside" aria-label="文章辅助信息">
      ${tocHtml(post.toc)}
      ${project ? contextCard(post, project) : ''}
    </aside>
  </div>
  ${navItems ? `<nav class="post-nav" aria-label="上一篇与下一篇">${navItems}</nav>` : ''}
</div>`;

  return layout(ctx, {
    title: post.title,
    description: post.summary,
    urlPath: post.url,
    main,
    ogType: 'article',
    published: post.date,
    modified: post.updated || post.date,
  });
}

/* ---------------- 标签索引 ---------------- */

export function renderTags(ctx) {
  const { posts, projects } = ctx;
  const map = new Map();
  const touch = (tag) => {
    if (!map.has(tag)) map.set(tag, { name: tag, posts: 0, projects: 0 });
    return map.get(tag);
  };
  for (const p of posts) for (const t of p.tags) touch(t).posts += 1;
  for (const p of projects) for (const t of p.tags) touch(t).projects += 1;

  const tags = [...map.values()].sort(
    (a, b) => b.posts + b.projects - (a.posts + a.projects) || a.name.localeCompare(b.name, 'zh-Hans-CN')
  );

  const rows = tags.length
    ? tags
        .map((t) => {
          const href = t.posts ? `/log/?tag=${encodeURIComponent(t.name)}` : '/projects/';
          const note = `出现在 ${t.posts} 篇记录${t.projects ? ` · ${t.projects} 个项目` : ''}`;
          return `<li><a class="tag-row" href="${href}"><span class="tag-row__name">#${esc(t.name)}</span><span class="tag-row__note">${esc(note)}</span><span class="tag-row__count">${t.posts + t.projects} 次</span></a></li>`;
        })
        .join('')
    : `<li><div class="empty" data-visible><p class="empty__title">还没有标签</p><p>在项目或记录的 front matter 里写上 <code>tags:</code> 就会出现在这里。</p></div></li>`;

  const main = `<div class="wrap page">
  <header class="page-head">
    <h1 class="page-head__title">标签</h1>
    <p class="page-head__lead">全部 ${tags.length} 个标签。点一个标签，会跳到已经按它筛选好的过程记录。</p>
  </header>
  <ul class="tag-cloud">${rows}</ul>
</div>`;

  return layout(ctx, {
    title: '标签',
    description: '按标签浏览全部过程记录与项目。',
    urlPath: '/tags/',
    main,
  });
}

/* ---------------- 独立页面（关于） ---------------- */

export function renderPage(ctx, page, activeHref) {
  const main = `<div class="wrap page">
  ${crumbs([
    { label: '首页', href: '/' },
    { label: page.title },
  ])}
  <header class="page-head">
    <h1 class="page-head__title">${esc(page.title)}</h1>
    ${page.summary ? `<p class="page-head__lead">${esc(page.summary)}</p>` : ''}
  </header>
  <div class="prose prose--page">${page.html}</div>
</div>`;

  return layout(ctx, {
    title: page.title,
    description: page.summary || ctx.site.description,
    urlPath: activeHref || `/${page.slug}/`,
    main,
  });
}

/* ---------------- 404 ---------------- */

export function render404(ctx) {
  const main = `<div class="wrap">
  <div class="notfound">
    <p class="notfound__code" aria-hidden="true">404</p>
    <h1 class="notfound__title">这一页没有存上档</h1>
    <p class="notfound__text">地址可能拼错了，或者这份记录已经被移走。可以回到首页，或者去过程记录里翻一翻。</p>
    <div class="notfound__links">
      <a class="link" href="/">回到首页</a>
      <a class="link" href="/log/">翻翻过程记录</a>
      <a class="link" href="/projects/">看看全部项目</a>
    </div>
  </div>
</div>`;
  return layout(ctx, { title: '页面不存在', description: '404：这一页没有存上档。', urlPath: '/404.html', main });
}

/* ---------------- RSS 与 sitemap ---------------- */

const rfc822 = (iso) => new Date(`${iso}T00:00:00Z`).toUTCString();
const cdata = (s) => String(s).replace(/\]\]>/g, ']]]]><![CDATA[>');

export function renderFeed(ctx) {
  const { site, posts } = ctx;
  const base = site.url.replace(/\/+$/, '');
  const items = posts
    .slice(0, site.feedCount || 20)
    .map(
      (p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${esc(base + p.url)}</link>
      <guid isPermaLink="true">${esc(base + p.url)}</guid>
      <pubDate>${rfc822(p.date)}</pubDate>
      <category>${esc(p.kind)}</category>
${p.tags.map((t) => `      <category>${esc(t)}</category>`).join('\n')}
      <description>${esc(p.summary)}</description>
      <content:encoded><![CDATA[${cdata(p.html)}]]></content:encoded>
    </item>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${esc(site.title)}</title>
    <link>${esc(base)}/</link>
    <description>${esc(site.description)}</description>
    <language>${esc(site.lang)}</language>
    <atom:link href="${esc(base)}/feed.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${rfc822(ctx.today)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

export function renderSitemap(ctx) {
  const base = ctx.site.url.replace(/\/+$/, '');
  const urls = ctx.sitemapEntries
    .map((e) => `  <url><loc>${esc(base + e.loc)}</loc><lastmod>${esc(e.lastmod)}</lastmod></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
