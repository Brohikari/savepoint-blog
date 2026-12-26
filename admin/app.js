/* 存档点 · 编辑台前端（无框架）
   - 登录 / 退出：/api/admin/login、/logout，会话走 HttpOnly Cookie
   - 列表 / 读取 / 保存 / 删除：/api/admin/list、/api/admin/file
   - 「过程记录」用表单编辑（标题、日期、类型、项目、标签、摘要、草稿、正文），也可切到「源文件」直接改 Markdown
   - 「项目」「页面」直接编辑源文件；保存即通过 GitHub API 提交，仓库 Webhook 触发 Altare 自动部署 */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var KINDS = ['日志', '复盘', '教程', '灵感'];
  var STATUS_PILL = { 进行中: 'seal', 已完成: 'jade', 搁置: 'ochre', 归档: '' };
  var TABS = [
    { key: 'posts', label: '过程记录', newLabel: '记录' },
    { key: 'projects', label: '项目', newLabel: '项目' },
    { key: 'pages', label: '页面', newLabel: '' }
  ];

  var state = {
    me: null,
    tab: 'posts',
    lists: { posts: null, projects: null, pages: null },
    loading: false,
    current: null,
    busy: false
  };
  var toastTimer = null;

  /* ---------------- 工具 ---------------- */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(kind, text, ms) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.textContent = text;
    toastEl.className = 'toast' + (kind === 'err' ? ' err' : kind === 'info' ? ' info' : '');
    toastEl.hidden = false;
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, ms || (kind === 'err' ? 9000 : 6000));
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function api(method, url, body) {
    return fetch(url, {
      method: method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (res.status === 401) {
          var e1 = new Error((data && data.error) || '请先登录');
          e1.unauth = true;
          throw e1;
        }
        if (!res.ok) throw new Error((data && data.error) || '请求失败（' + res.status + '）');
        return data;
      });
    });
  }

  function handleUnauth(err) {
    if (err && err.unauth) {
      state.me = state.me || {};
      state.me.authed = false;
      state.current = null;
      render();
      return true;
    }
    return false;
  }

  /* ---------------- 记录的 Markdown 读写 ---------------- */

  function fmGet(fm, key) {
    var r = new RegExp('^' + key + ':[ \\t]*(.*)$', 'm').exec(fm);
    if (!r) return '';
    var raw = r[1].trim();
    if (raw.charAt(0) === '"') {
      var end = -1;
      for (var i = 1; i < raw.length; i++) {
        if (raw.charAt(i) === '"' && raw.charAt(i - 1) !== '\\') {
          end = i;
          break;
        }
      }
      if (end > 0) {
        try {
          return String(JSON.parse(raw.slice(0, end + 1))).trim();
        } catch (e) {
          return raw.slice(1, end).trim();
        }
      }
    } else if (raw.charAt(0) === "'") {
      var end2 = raw.indexOf("'", 1);
      if (end2 > 0) return raw.slice(1, end2).replace(/''/g, "'").trim();
    }
    var hash = raw.search(/\s+#/);
    if (hash !== -1) raw = raw.slice(0, hash);
    return raw.trim();
  }

  function parsePost(text) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
    if (!m) return null;
    var fm = m[1];
    var tags = fmGet(fm, 'tags');
    if (tags.charAt(0) === '[') {
      tags = tags
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map(function (s) {
          return s.trim().replace(/^["']|["']$/g, '');
        })
        .filter(Boolean)
        .join(', ');
    }
    return {
      fields: {
        title: fmGet(fm, 'title'),
        date: fmGet(fm, 'date'),
        kind: fmGet(fm, 'kind') || '日志',
        project: fmGet(fm, 'project'),
        tags: tags,
        summary: fmGet(fm, 'summary'),
        updated: fmGet(fm, 'updated'),
        draft: fmGet(fm, 'draft') === 'true'
      },
      body: m[2]
    };
  }

  function q(s) {
    return JSON.stringify(String(s == null ? '' : s));
  }

  function composePost(f) {
    var lines = ['---', 'title: ' + q(f.title.trim()), 'date: ' + f.date];
    if (f.project) lines.push('project: ' + f.project);
    lines.push('kind: ' + (f.kind || '日志'));
    lines.push(
      'tags: [' +
        f.tags
          .split(/[,，]/)
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean)
          .join(', ') +
        ']'
    );
    if (f.summary.trim()) lines.push('summary: ' + q(f.summary.trim()));
    if (f.updated) lines.push('updated: ' + f.updated);
    if (f.draft) lines.push('draft: true');
    lines.push('---', '', f.body.replace(/\r\n/g, '\n').replace(/^\s*\n+/, '').replace(/\s+$/, ''), '');
    return lines.join('\n');
  }

  function newProjectTemplate(date) {
    return [
      '---',
      'title: "新项目"',
      'status: "进行中"',
      'started: ' + date,
      'summary: "用一句话说明这个项目是什么。"',
      'tags: []',
      '# 可选：ended（结束日期）、links（相关链接）、artifacts（留存物清单），写法可参考已有项目文件',
      'outcome: "最后拿到了什么（支持 **加粗**）。"',
      '---',
      '',
      '在这里写项目说明：为什么做、做成了什么样。',
      ''
    ].join('\n');
  }

  /* ---------------- 渲染：登录 / 未启用 ---------------- */

  function renderDisabled() {
    app.innerHTML =
      '<div class="login-wrap"><div class="login-card">' +
      '<div class="brand"><span class="seal">存</span><span>存档点 · 编辑台</span></div>' +
      '<p class="login-hint">编辑台还没有启用。在 Altare 控制台的应用环境变量里设置 <code>ADMIN_PASSWORD</code>（以及 <code>GITHUB_TOKEN</code>）并重新部署后，这里就可以用了。</p>' +
      '<a class="muted-link" href="/">← 返回博客</a>' +
      '</div></div>';
  }

  function renderLogin() {
    var oauth = state.me && state.me.oauth;
    var who = (state.me && state.me.login) || '';
    var body;
    if (oauth) {
      body =
        '<p class="login-hint">点击下方按钮，用 GitHub 账号' + (who ? '（' + esc(who) + '）' : '') + '授权登录。首次需要点一次 Authorize，授权仅用于读写本仓库内容；登录后即可在浏览器里直接修改文章与项目。</p>' +
        '<a class="btn btn-primary btn-block" href="/api/admin/oauth/start">使用 GitHub 登录</a>';
    } else {
      body =
        '<p class="login-hint">输入管理密码后，就能在浏览器里直接修改文章与项目。保存即提交到 GitHub，约半分钟后自动上线。</p>' +
        '<form data-form="login" class="stack" novalidate>' +
        '<label class="field"><span>管理密码</span><input type="password" name="password" autocomplete="current-password" required></label>' +
        '<button class="btn btn-primary" type="submit">进入编辑台</button>' +
        '<p class="form-error" data-error></p>' +
        '</form>';
    }
    app.innerHTML =
      '<div class="login-wrap"><div class="login-card">' +
      '<div class="brand"><span class="seal">存</span><span>存档点 · 编辑台</span></div>' +
      body +
      '<a class="muted-link" href="/">← 返回博客</a>' +
      '</div></div>';
    var input = app.querySelector('input[name="password"]');
    if (input) input.focus();
  }

  /* ---------------- 渲染：主界面 ---------------- */

  function renderSidebar() {
    var tab = TABS.filter(function (t) {
      return t.key === state.tab;
    })[0];
    var items = state.lists[state.tab];
    var tabsHtml = TABS.map(function (t) {
      return (
        '<button class="tab" type="button" role="tab" data-action="tab" data-tab="' + t.key + '" aria-selected="' + (t.key === state.tab ? 'true' : 'false') + '">' + esc(t.label) + '</button>'
      );
    }).join('');

    var listHtml;
    if (items == null) {
      listHtml = '<li class="list-empty">加载中…</li>';
    } else if (!items.length) {
      listHtml = '<li class="list-empty">还没有内容' + (tab.newLabel ? '，点上面的「新建' + tab.newLabel + '」开始。' : '。') + '</li>';
    } else {
      listHtml = items
        .map(function (it) {
          var active = state.current && !state.current.isNew && state.current.path === it.path;
          var meta = [];
          if (it.date) meta.push(esc(it.date));
          if (it.status) meta.push('<span class="pill ' + (STATUS_PILL[it.status] || '') + '">' + esc(it.status) + '</span>');
          if (it.kind) meta.push(esc(it.kind));
          if (it.draft) meta.push('<span class="pill seal">草稿</span>');
          if (!it.date && !it.status) meta.push(esc(it.name));
          return (
            '<li><button class="item' + (active ? ' active' : '') + '" type="button" data-action="open" data-path="' + esc(it.path) + '">' +
            '<span class="item-title">' + esc(it.title || it.name) + '</span>' +
            '<span class="item-meta">' + meta.join('') + '</span>' +
            '</button></li>'
          );
        })
        .join('');
    }

    var banner = state.me && !state.me.hasToken ? '<div class="banner">还没有配置 <code>GITHUB_TOKEN</code>：可以浏览，但保存会失败。在 Altare 应用的环境变量里添加后即可写入。</div>' : '';

    return (
      '<aside class="sidebar">' +
      '<div class="tabs" role="tablist" aria-label="内容类型">' + tabsHtml + '</div>' +
      (tab.newLabel ? '<button class="btn btn-primary btn-block" type="button" data-action="new">＋ 新建' + esc(tab.newLabel) + '</button>' : '') +
      banner +
      '<ul class="list">' + listHtml + '</ul>' +
      '</aside>'
    );
  }

  function projectSelect(selected) {
    var items = state.lists.projects || [];
    var opts = ['<option value="">（不关联项目）</option>'];
    items.forEach(function (p) {
      var slug = p.name.replace(/\.md$/, '');
      opts.push('<option value="' + esc(slug) + '"' + (slug === selected ? ' selected' : '') + '>' + esc(p.title || slug) + '</option>');
    });
    if (selected && !items.some(function (p) { return p.name.replace(/\.md$/, '') === selected; })) {
      opts.push('<option value="' + esc(selected) + '" selected>' + esc(selected) + '（找不到对应项目）</option>');
    }
    return opts.join('');
  }

  function actionsHtml(cur) {
    return (
      '<div class="actions">' +
      '<button class="btn btn-primary" type="submit"' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? '提交中…' : '保存并上线') + '</button>' +
      '<span class="hint">保存 = 提交到 GitHub，约 20～40 秒后自动上线</span>' +
      '<span class="spacer"></span>' +
      (cur.isNew ? '' : '<button class="btn btn-danger" type="button" data-action="delete">删除</button>') +
      '</div>'
    );
  }

  function renderPostEditor(cur) {
    var seg =
      '<div class="seg" role="group" aria-label="编辑方式">' +
      '<button type="button" data-action="mode" data-mode="form" aria-pressed="' + (cur.mode === 'form' ? 'true' : 'false') + '">表单</button>' +
      '<button type="button" data-action="mode" data-mode="source" aria-pressed="' + (cur.mode === 'source' ? 'true' : 'false') + '">源文件</button>' +
      '</div>';

    var body;
    if (cur.mode === 'form') {
      var f = cur.fields;
      body =
        '<form data-form="post" class="stack" novalidate>' +
        '<label class="field"><span>标题</span><input name="title" value="' + esc(f.title) + '" required autocomplete="off"></label>' +
        '<div class="grid3">' +
        '<label class="field"><span>日期</span><input name="date" type="date" value="' + esc(f.date) + '" required></label>' +
        '<label class="field"><span>类型</span><select name="kind">' +
        KINDS.map(function (k) { return '<option' + (k === f.kind ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="field"><span>所属项目</span><select name="project">' + projectSelect(f.project) + '</select></label>' +
        '</div>' +
        '<label class="field"><span>标签 <small>用逗号分隔，例如：Altare, 部署</small></span><input name="tags" value="' + esc(f.tags) + '" autocomplete="off"></label>' +
        '<label class="field"><span>摘要 <small>列表里显示的一句话；不写则自动取正文开头</small></span><textarea name="summary" rows="2">' + esc(f.summary) + '</textarea></label>' +
        '<div class="grid2">' +
        '<label class="field"><span>修订日期 <small>可选</small></span><input name="updated" type="date" value="' + esc(f.updated) + '"></label>' +
        '<label class="check"><input type="checkbox" name="draft"' + (f.draft ? ' checked' : '') + '> 草稿（保存但不显示在站点上）</label>' +
        '</div>' +
        (cur.isNew
          ? '<label class="field"><span>文件名 slug <small>可选，小写字母/数字/连字符；留空则按标题自动生成「日期-拼音」</small></span><input name="slug" value="' + esc(cur.slug || '') + '" placeholder="例如 my-first-post" autocomplete="off"></label>'
          : '') +
        '<label class="field"><span>正文 <small>Markdown：## 小标题、列表、表格、代码块、图片</small></span><textarea name="body" class="body" spellcheck="false">' + esc(cur.body) + '</textarea></label>' +
        actionsHtml(cur) +
        '</form>';
    } else {
      body =
        '<form data-form="source" class="stack" novalidate>' +
        '<p class="editor-sub">源文件模式：下面是整个 Markdown 文件（--- 包裹的 front matter + 正文）。保存前会校验 title / date / kind / draft / project 等字段。</p>' +
        '<textarea name="source" class="body source" spellcheck="false" aria-label="源文件">' + esc(cur.text) + '</textarea>' +
        actionsHtml(cur) +
        '</form>';
    }

    return (
      '<div class="editor">' +
      '<div class="editor-head"><div><h1 class="editor-title">' + esc(cur.isNew ? '新建记录' : cur.fields.title || '（未命名）') + '</h1>' +
      '<p class="editor-sub">' + esc(cur.isNew ? '保存后生成 content/posts/…' : cur.path) + '</p></div>' + seg + '</div>' +
      body +
      '</div>'
    );
  }

  function renderRawEditor(cur) {
    var title = '（未命名）';
    var m = /^title:[ \t]*(.*)$/m.exec(cur.text || '');
    if (m) {
      var v = m[1].trim();
      if (v.charAt(0) === '"') { try { v = JSON.parse(v); } catch (e) { v = v.replace(/^"|"$/g, ''); } }
      if (v) title = v;
    }
    var typeLabel = cur.type === 'projects' ? '项目' : '页面';
    var hint =
      cur.type === 'projects'
        ? '直接编辑项目文件：--- 包裹的 YAML 头部（title、status、started、ended、summary、tags、links、artifacts、outcome）+ Markdown 正文。'
        : '直接编辑整个页面文件（YAML 头部 + Markdown 正文）。';

    return (
      '<div class="editor">' +
      '<div class="editor-head"><div><h1 class="editor-title">' + esc(cur.isNew ? '新建' + typeLabel : title) + '</h1>' +
      '<p class="editor-sub">' + esc(cur.isNew ? '保存后生成 content/' + cur.type + '/…' : cur.path) + '</p></div></div>' +
      '<form data-form="source" class="stack" novalidate>' +
      (cur.isNew
        ? '<label class="field"><span>文件 slug <small>必填：小写字母、数字、连字符，例如 balcony-tomatoes</small></span><input name="slug" value="' + esc(cur.slug || '') + '" placeholder="my-project" autocomplete="off" required></label>'
        : '') +
      '<p class="editor-sub">' + esc(hint) + '</p>' +
      '<textarea name="source" class="body source" spellcheck="false" aria-label="源文件">' + esc(cur.text) + '</textarea>' +
      actionsHtml(cur) +
      '</form>' +
      '</div>'
    );
  }

  function renderMain() {
    var cur = state.current;
    var editorHtml;
    if (!cur) {
      var tab = TABS.filter(function (t) { return t.key === state.tab; })[0];
      editorHtml =
        '<div class="empty-state"><div><strong>从左侧选一篇来改</strong>' +
        (tab.newLabel ? '或者点「＋ 新建' + esc(tab.newLabel) + '」写新的。' : '') +
        '<br>保存后会提交到 GitHub，仓库 Webhook 会自动触发重新部署上线。</div></div>';
    } else if (cur.type === 'posts') {
      editorHtml = renderPostEditor(cur);
    } else {
      editorHtml = renderRawEditor(cur);
    }

    app.innerHTML =
      '<header class="topbar">' +
      '<a class="brand" href="/admin" data-action="home"><span class="seal">存</span><span>存档点 <span class="slash">/</span> 编辑台</span></a>' +
      (state.me && state.me.repo ? '<span class="repo-chip" title="保存会提交到这个仓库">GitHub · ' + esc(state.me.repo) + ' · ' + esc(state.me.branch) + '</span>' : '') +
      '<span class="spacer"></span>' +
      '<a class="btn btn-ghost" href="/" target="_blank" rel="noopener">查看站点 ↗</a>' +
      '<button class="btn btn-ghost" type="button" data-action="logout">退出</button>' +
      '</header>' +
      '<div class="layout">' + renderSidebar() + '<main class="main">' + editorHtml + '</main></div>';
  }

  function render() {
    if (!state.me) return;
    if (!state.me.enabled) return renderDisabled();
    if (!state.me.authed) return renderLogin();
    renderMain();
  }

  /* ---------------- 数据操作 ---------------- */

  function loadAll() {
    state.loading = true;
    render();
    return Promise.all([api('GET', '/api/admin/list?type=' + state.tab), api('GET', '/api/admin/list?type=projects')])
      .then(function (res) {
        state.lists[state.tab] = res[0].items;
        state.lists.projects = res[1].items;
      })
      .catch(function (err) {
        if (handleUnauth(err)) return;
        toast('err', err.message);
        if (state.lists[state.tab] == null) state.lists[state.tab] = [];
      })
      .then(function () {
        state.loading = false;
        render();
      });
  }

  function refreshLists() {
    return Promise.all([api('GET', '/api/admin/list?type=' + state.tab), api('GET', '/api/admin/list?type=projects')])
      .then(function (res) {
        state.lists[state.tab] = res[0].items;
        state.lists.projects = res[1].items;
      })
      .catch(function () {});
  }

  function switchTab(tab) {
    if (tab === state.tab) return;
    if (state.current && state.current.dirty && !confirm('当前编辑还没保存，切换后修改会丢失。继续？')) return;
    state.tab = tab;
    state.current = null;
    if (state.lists[tab] != null) {
      render();
      return;
    }
    state.loading = true;
    render();
    api('GET', '/api/admin/list?type=' + tab)
      .then(function (res) {
        state.lists[tab] = res.items;
        if (tab === 'projects') state.lists.projects = res.items;
      })
      .catch(function (err) {
        if (handleUnauth(err)) return;
        toast('err', err.message);
        state.lists[tab] = [];
      })
      .then(function () {
        state.loading = false;
        render();
      });
  }

  function openFile(filePath) {
    if (state.current && state.current.dirty && !confirm('当前编辑还没保存，打开别的文件会丢失修改。继续？')) return;
    api('GET', '/api/admin/file?path=' + encodeURIComponent(filePath))
      .then(function (data) {
        var type = /^content\/(posts|projects|pages)\//.exec(filePath)[1];
        var cur = { type: type, path: filePath, sha: data.sha, text: data.text, isNew: false, dirty: false, slug: '' };
        if (type === 'posts') {
          var parsed = parsePost(data.text);
          if (parsed) {
            cur.mode = 'form';
            cur.fields = parsed.fields;
            cur.body = parsed.body;
          } else {
            cur.mode = 'source';
          }
        } else {
          cur.mode = 'source';
        }
        state.current = cur;
        render();
        var first = app.querySelector('input[name="title"], textarea[name="source"]');
        if (first && window.innerWidth > 860) first.focus({ preventScroll: true });
      })
      .catch(function (err) {
        if (handleUnauth(err)) return;
        toast('err', err.message);
      });
  }

  function startNew() {
    if (state.current && state.current.dirty && !confirm('当前编辑还没保存，新建会丢失修改。继续？')) return;
    if (state.tab === 'posts') {
      state.current = {
        type: 'posts',
        path: null,
        sha: null,
        isNew: true,
        mode: 'form',
        slug: '',
        dirty: false,
        fields: { title: '', date: today(), kind: '日志', project: '', tags: '', summary: '', updated: '', draft: false },
        body: ''
      };
      render();
      var input = app.querySelector('input[name="title"]');
      if (input) input.focus();
    } else if (state.tab === 'projects') {
      state.current = { type: 'projects', path: null, sha: null, isNew: true, mode: 'source', slug: '', dirty: false, text: newProjectTemplate(today()) };
      render();
      var slug = app.querySelector('input[name="slug"]');
      if (slug) slug.focus();
    }
  }

  function readFormFields(form) {
    var fd = new FormData(form);
    return {
      title: String(fd.get('title') || '').trim(),
      date: String(fd.get('date') || ''),
      kind: String(fd.get('kind') || '日志'),
      project: String(fd.get('project') || ''),
      tags: String(fd.get('tags') || ''),
      summary: String(fd.get('summary') || ''),
      updated: String(fd.get('updated') || ''),
      draft: fd.get('draft') === 'on',
      slug: String(fd.get('slug') || '').trim(),
      body: String(fd.get('body') || '')
    };
  }

  function saveCurrent(form) {
    if (state.busy) return;
    var cur = state.current;
    if (!cur) return;
    var text;
    var filePath = cur.path;
    var slugInput = '';

    if (cur.type === 'posts' && cur.mode === 'form') {
      var f = readFormFields(form);
      if (!f.title) return toast('err', '先写标题');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return toast('err', '日期格式应为 YYYY-MM-DD');
      text = composePost(f);
      cur.fields = f;
      cur.body = f.body;
      slugInput = f.slug;
    } else {
      var ta = app.querySelector('textarea[name="source"]');
      text = ta ? ta.value : cur.text;
      if (cur.isNew) {
        var slugEl = app.querySelector('input[name="slug"]');
        slugInput = slugEl ? slugEl.value.trim() : '';
      }
    }

    if (cur.isNew && cur.type === 'projects') {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(slugInput)) return toast('err', '文件 slug 必填，只能用小写字母、数字和连字符（例如 balcony-tomatoes）');
      filePath = 'content/projects/' + slugInput + '.md';
    }
    if (cur.isNew && cur.type === 'posts') {
      if (slugInput) {
        if (!/^[a-z0-9][a-z0-9-]*$/.test(slugInput)) return toast('err', 'slug 只能用小写字母、数字和连字符');
        filePath = 'content/posts/' + slugInput + '.md';
      } else {
        var dateForSlug = cur.fields ? cur.fields.date : today();
        state.busy = true;
        render();
        api('GET', '/api/admin/slug?title=' + encodeURIComponent(cur.fields.title) + '&date=' + encodeURIComponent(dateForSlug))
          .then(function (res) {
            state.busy = false;
            return commitSave(cur, 'content/posts/' + res.slug + '.md', text);
          })
          .catch(function (err) {
            state.busy = false;
            if (handleUnauth(err)) return;
            toast('err', err.message);
            render();
          });
        return;
      }
    }
    commitSave(cur, filePath, text);
  }

  function commitSave(cur, filePath, text) {
    state.busy = true;
    render();
    var payload = { path: filePath, text: text };
    if (!cur.isNew && cur.sha) payload.sha = cur.sha;
    api('PUT', '/api/admin/file', payload)
      .then(function (res) {
        cur.path = res.path;
        cur.sha = res.sha;
        cur.isNew = false;
        cur.text = text;
        cur.dirty = false;
        state.busy = false;
        toast('ok', '已提交（' + res.commit + '），约 20～40 秒后自动上线', 8000);
        return refreshLists().then(function () {
          render();
        });
      })
      .catch(function (err) {
        state.busy = false;
        if (handleUnauth(err)) return;
        toast('err', err.message, 10000);
        render();
      });
  }

  function deleteCurrent() {
    var cur = state.current;
    if (!cur || cur.isNew || state.busy) return;
    if (!confirm('确定删除 ' + cur.path + '？\n会提交一次删除，约半分钟后从站点消失（仍可在 GitHub 的历史里找回）。')) return;
    state.busy = true;
    render();
    api('DELETE', '/api/admin/file', { path: cur.path, sha: cur.sha })
      .then(function (res) {
        state.busy = false;
        state.current = null;
        toast('ok', '已删除（' + res.commit + '），约 20～40 秒后生效', 8000);
        return refreshLists().then(function () {
          render();
        });
      })
      .catch(function (err) {
        state.busy = false;
        if (handleUnauth(err)) return;
        toast('err', err.message, 10000);
        render();
      });
  }

  function switchMode(mode) {
    var cur = state.current;
    if (!cur || cur.type !== 'posts' || cur.mode === mode) return;
    if (mode === 'source') {
      var form = app.querySelector('form[data-form="post"]');
      if (form) {
        var f = readFormFields(form);
        cur.fields = f;
        cur.body = f.body;
        cur.text = composePost(f);
      }
      cur.mode = 'source';
      render();
    } else {
      var ta = app.querySelector('textarea[name="source"]');
      var text = ta ? ta.value : cur.text;
      var parsed = parsePost(text);
      if (!parsed) {
        toast('err', '源文件的 front matter 格式不对（需要以 --- 开头、--- 结束），先修好再切回表单');
        return;
      }
      cur.text = text;
      cur.fields = parsed.fields;
      cur.body = parsed.body;
      cur.mode = 'form';
      render();
    }
  }

  /* ---------------- 事件 ---------------- */

  app.addEventListener('submit', function (event) {
    var form = event.target.closest('form');
    if (!form) return;
    event.preventDefault();
    var kind = form.getAttribute('data-form');
    if (kind === 'login') {
      var password = String(new FormData(form).get('password') || '');
      var errEl = form.querySelector('[data-error]');
      var btn = form.querySelector('button[type="submit"]');
      errEl.textContent = '';
      if (!password) {
        errEl.textContent = '请输入密码';
        return;
      }
      btn.disabled = true;
      api('POST', '/api/admin/login', { password: password })
        .then(function () {
          state.me.authed = true;
          return loadAll();
        })
        .catch(function (err) {
          errEl.textContent = err.message;
          btn.disabled = false;
        });
    } else if (kind === 'post' || kind === 'source') {
      saveCurrent(form);
    }
  });

  app.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-action]');
    if (!btn) return;
    var action = btn.getAttribute('data-action');
    if (action === 'tab') {
      switchTab(btn.getAttribute('data-tab'));
    } else if (action === 'open') {
      openFile(btn.getAttribute('data-path'));
    } else if (action === 'new') {
      startNew();
    } else if (action === 'mode') {
      switchMode(btn.getAttribute('data-mode'));
    } else if (action === 'delete') {
      deleteCurrent();
    } else if (action === 'logout') {
      api('POST', '/api/admin/logout', {}).catch(function () {}).then(function () {
        state.me.authed = false;
        state.current = null;
        render();
      });
    } else if (action === 'home') {
      event.preventDefault();
      if (state.current && state.current.dirty && !confirm('当前编辑还没保存，确定回到空白编辑台？')) return;
      state.current = null;
      render();
    }
  });

  app.addEventListener('input', function () {
    if (state.current) state.current.dirty = true;
  });

  window.addEventListener('beforeunload', function (event) {
    if (state.current && state.current.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* ---------------- 启动 ---------------- */

  fetch('/api/admin/me', { credentials: 'same-origin' })
    .then(function (res) {
      if (res.status === 404) return { enabled: false };
      return res.json();
    })
    .then(function (me) {
      state.me = me;
      if (!me.enabled) return renderDisabled();
      if (!me.authed) return renderLogin();
      return loadAll();
    })
    .catch(function (err) {
      app.innerHTML = '<div class="login-wrap"><div class="login-card"><p class="form-error">打不开编辑台：' + esc(err.message) + '</p><a class="muted-link" href="/">← 返回博客</a></div></div>';
    });
})();
