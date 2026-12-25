/* 存档点 · 浏览器端增强（无框架、无依赖）
   1. 深浅色切换   2. 搜索对话框（Ctrl/⌘ + K）
   3. 记录 / 项目筛选   4. 代码复制   5. 文章目录高亮 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;

  /* ---------- 0. 年表：窄屏默认滚到「今天」一侧 ---------- */
  doc.querySelectorAll('.chrono__scroll').forEach(function (el) {
    if (el.scrollWidth > el.clientWidth + 4) el.scrollLeft = el.scrollWidth;
  });

  /* ---------- 1. 深浅色 ---------- */
  var mq = window.matchMedia('(prefers-color-scheme: dark)');

  function readStored() {
    try {
      return localStorage.getItem('sp-theme');
    } catch (e) {
      return null;
    }
  }

  function syncTheme(theme) {
    doc.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      var tip = theme === 'dark' ? '切换到浅色模式' : '切换到深色模式';
      btn.setAttribute('title', tip);
    });
  }

  function setTheme(theme) {
    root.dataset.theme = theme;
    syncTheme(theme);
  }

  syncTheme(root.dataset.theme || (mq.matches ? 'dark' : 'light'));

  doc.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      setTheme(next);
      try {
        localStorage.setItem('sp-theme', next);
      } catch (e) {
        /* 忽略 */
      }
    });
  });

  var onSystemChange = function (e) {
    if (!readStored()) setTheme(e.matches ? 'dark' : 'light');
  };
  if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
  else if (mq.addListener) mq.addListener(onSystemChange);

  /* ---------- 2. 搜索 ---------- */
  var dlg = doc.getElementById('search-dialog');

  if (dlg && typeof dlg.showModal === 'function') {
    var input = dlg.querySelector('.search__input');
    var list = dlg.querySelector('.search__results');
    var hint = dlg.querySelector('.search__hint');
    var indexPromise = null;
    var indexData = null;
    var results = [];
    var active = 0;

    var loadIndex = function () {
      if (!indexPromise) {
        indexPromise = fetch('/search.json')
          .then(function (r) {
            return r.ok ? r.json() : [];
          })
          .catch(function () {
            return [];
          });
      }
      return indexPromise;
    };

    var el = function (tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    var setActive = function (i) {
      if (!results.length) return;
      active = (i + results.length) % results.length;
      Array.prototype.forEach.call(list.children, function (li, idx) {
        li.setAttribute('aria-selected', idx === active ? 'true' : 'false');
      });
      var cur = list.children[active];
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    };

    var render = function (items, message) {
      results = items;
      active = 0;
      list.textContent = '';
      if (!items.length) {
        list.appendChild(el('li', 'search__empty', message || '没有找到相关内容。换个关键词试试，比如项目名、标签或年份。'));
        return;
      }
      items.forEach(function (item, i) {
        var li = el('li', 'search__result');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
        var a = el('a');
        a.href = item.url;
        a.appendChild(el('span', 'search__type', item.type === 'project' ? '项目' : '记录'));
        var body = el('span');
        body.appendChild(el('span', 'search__title', item.title));
        body.lastChild.style.display = 'block';
        body.appendChild(el('span', 'search__summary', item.summary || ''));
        a.appendChild(body);
        li.appendChild(a);
        list.appendChild(li);
      });
    };

    var run = function () {
      var query = input.value.trim().toLowerCase();
      if (!indexData) return;
      if (!query) {
        render(indexData.slice(0, 6));
        if (hint) hint.textContent = '最近更新 · 输入关键词可搜索标题、摘要和标签';
        return;
      }
      var tokens = query.split(/\s+/).filter(Boolean);
      var hits = [];
      indexData.forEach(function (item) {
        var hay = item.haystack || '';
        var ok = tokens.every(function (t) {
          return hay.indexOf(t) !== -1;
        });
        if (!ok) return;
        var title = (item.title || '').toLowerCase();
        var score = 0;
        tokens.forEach(function (t) {
          if (title.indexOf(t) === -1) score += 2;
        });
        if (title.indexOf(query) !== -1) score -= 1;
        hits.push({ item: item, score: score, date: item.date || '' });
      });
      hits.sort(function (a, b) {
        return a.score - b.score || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
      });
      render(
        hits.slice(0, 8).map(function (h) {
          return h.item;
        })
      );
      if (hint) hint.textContent = '查到 ' + hits.length + ' 条 · ↑ ↓ 选择 · 回车打开';
    };

    var openSearch = function (event) {
      if (event) event.preventDefault();
      if (dlg.open) return;
      dlg.showModal();
      input.value = '';
      input.focus();
      list.textContent = '';
      list.appendChild(el('li', 'search__empty', '正在载入索引…'));
      if (hint) hint.textContent = '输入关键词搜索项目、记录与标签';
      loadIndex().then(function (data) {
        indexData = data;
        if (dlg.open) run();
      });
    };

    doc.querySelectorAll('[data-search-open]').forEach(function (trigger) {
      trigger.addEventListener('click', openSearch);
    });

    input.addEventListener('input', run);

    input.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive(active + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive(active - 1);
      } else if (event.key === 'Enter') {
        var cur = results[active];
        if (cur) {
          event.preventDefault();
          window.location.href = cur.url;
        }
      }
    });

    dlg.addEventListener('click', function (event) {
      if (event.target === dlg) dlg.close();
    });

    doc.addEventListener('keydown', function (event) {
      var key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault();
        if (dlg.open) dlg.close();
        else openSearch();
      }
    });
  }

  /* ---------- 3a. 过程记录筛选 ---------- */
  var logRoot = doc.querySelector('[data-log-filter]');
  if (logRoot) {
    var logItems = Array.prototype.slice.call(doc.querySelectorAll('[data-log-item]'));
    var logGroups = Array.prototype.slice.call(doc.querySelectorAll('[data-log-group]'));
    var chipGroups = Array.prototype.slice.call(logRoot.querySelectorAll('[data-chip-group]'));
    var searchBox = logRoot.querySelector('[data-filter-search]');
    var statusLine = logRoot.querySelector('[data-filter-status]');
    var emptyBox = doc.querySelector('[data-log-empty]');
    var keys = chipGroups.map(function (g) {
      return g.dataset.chipGroup;
    });
    var state = {};
    keys.forEach(function (k) {
      state[k] = 'all';
    });
    state.q = '';

    var params = new URLSearchParams(window.location.search);
    keys.forEach(function (k) {
      if (params.get(k)) state[k] = params.get(k);
    });
    if (params.get('q') && searchBox) {
      state.q = params.get('q').toLowerCase();
      searchBox.value = params.get('q');
    }

    var syncChips = function () {
      chipGroups.forEach(function (g) {
        var k = g.dataset.chipGroup;
        var found = false;
        g.querySelectorAll('[data-value]').forEach(function (btn) {
          var on = btn.dataset.value === state[k];
          if (on) found = true;
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        if (!found) state[k] = 'all';
        g.querySelectorAll('[data-value]').forEach(function (btn) {
          btn.setAttribute('aria-pressed', btn.dataset.value === state[k] ? 'true' : 'false');
        });
      });
    };

    var applyLog = function (pushUrl) {
      var tokens = state.q.split(/\s+/).filter(Boolean);
      var visible = 0;
      logItems.forEach(function (item) {
        var ok = true;
        keys.forEach(function (k) {
          if (!ok || state[k] === 'all') return;
          if (k === 'tag') {
            // 标签是复数属性 data-tags（空格分隔），按整词匹配
            ok = (' ' + (item.dataset.tags || '') + ' ').indexOf(' ' + state[k] + ' ') !== -1;
          } else {
            ok = item.dataset[k] === state[k];
          }
        });
        if (ok && tokens.length) {
          var hay = item.dataset.search || '';
          ok = tokens.every(function (t) {
            return hay.indexOf(t) !== -1;
          });
        }
        item.classList.toggle('is-filtered-out', !ok);
        if (ok) visible++;
      });
      logGroups.forEach(function (group) {
        group.classList.toggle('is-filtered-out', !group.querySelector('[data-log-item]:not(.is-filtered-out)'));
      });
      if (emptyBox) emptyBox.toggleAttribute('data-visible', visible === 0);
      if (statusLine) statusLine.textContent = '显示 ' + visible + ' / ' + logItems.length + ' 篇';
      if (pushUrl) {
        var p = new URLSearchParams();
        keys.forEach(function (k) {
          if (state[k] !== 'all') p.set(k, state[k]);
        });
        if (state.q) p.set('q', state.q);
        var qs = p.toString();
        window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
      }
    };

    chipGroups.forEach(function (g) {
      g.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-value]');
        if (!btn) return;
        state[g.dataset.chipGroup] = btn.dataset.value;
        syncChips();
        applyLog(true);
      });
    });

    if (searchBox) {
      var timer = null;
      searchBox.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          state.q = searchBox.value.trim().toLowerCase();
          applyLog(true);
        }, 120);
      });
    }

    syncChips();
    applyLog(false);
  }

  /* ---------- 3b. 项目状态筛选 ---------- */
  var projRoot = doc.querySelector('[data-project-filter]');
  if (projRoot) {
    var projItems = Array.prototype.slice.call(doc.querySelectorAll('[data-project-item]'));
    var projEmpty = doc.querySelector('[data-project-empty]');
    var current = 'all';
    var params2 = new URLSearchParams(window.location.search);
    if (params2.get('status')) current = params2.get('status');

    var applyProjects = function (pushUrl) {
      var visible = 0;
      projItems.forEach(function (item) {
        var ok = current === 'all' || item.dataset.status === current;
        item.classList.toggle('is-filtered-out', !ok);
        if (ok) visible++;
      });
      projRoot.querySelectorAll('[data-value]').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.dataset.value === current ? 'true' : 'false');
      });
      if (projEmpty) projEmpty.toggleAttribute('data-visible', visible === 0);
      if (pushUrl) {
        window.history.replaceState(null, '', window.location.pathname + (current === 'all' ? '' : '?status=' + encodeURIComponent(current)));
      }
    };

    projRoot.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-value]');
      if (!btn) return;
      current = btn.dataset.value;
      applyProjects(true);
    });

    applyProjects(false);
  }

  /* ---------- 4. 代码复制 ---------- */
  doc.querySelectorAll('.code-block').forEach(function (block) {
    var pre = block.querySelector('pre');
    if (!pre || !navigator.clipboard) return;
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = '复制';
    btn.setAttribute('aria-label', '复制代码');
    var reset = null;
    btn.addEventListener('click', function () {
      navigator.clipboard.writeText(pre.innerText).then(function () {
        btn.textContent = '已复制';
        btn.dataset.copied = 'true';
        clearTimeout(reset);
        reset = setTimeout(function () {
          btn.textContent = '复制';
          delete btn.dataset.copied;
        }, 1600);
      });
    });
    block.appendChild(btn);
  });

  /* ---------- 5. 文章目录高亮 ---------- */
  var tocLinks = Array.prototype.slice.call(doc.querySelectorAll('.toc a'));
  if (tocLinks.length) {
    var headings = tocLinks
      .map(function (a) {
        var id = a.getAttribute('href').slice(1);
        try {
          id = decodeURIComponent(id);
        } catch (e) {
          /* 保留原样 */
        }
        return doc.getElementById(id);
      })
      .filter(Boolean);

    if (headings.length) {
      var ticking = false;
      var spy = function () {
        ticking = false;
        var y = window.scrollY + 140;
        var cur = headings[0].id;
        headings.forEach(function (h) {
          if (h.getBoundingClientRect().top + window.scrollY <= y) cur = h.id;
        });
        tocLinks.forEach(function (a) {
          var id = a.getAttribute('href').slice(1);
          try {
            id = decodeURIComponent(id);
          } catch (e) {
            /* 保留原样 */
          }
          a.classList.toggle('is-active', id === cur);
        });
      };
      window.addEventListener(
        'scroll',
        function () {
          if (!ticking) {
            ticking = true;
            window.requestAnimationFrame(spy);
          }
        },
        { passive: true }
      );
      spy();
    }
  }
})();
