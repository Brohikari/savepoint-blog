/* 在首帧绘制前确定深浅色，避免闪烁；无 JS 时由 light-dark() 跟随系统 */
(function () {
  try {
    var stored = localStorage.getItem('sp-theme');
    var theme =
      stored === 'light' || stored === 'dark'
        ? stored
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    document.documentElement.dataset.theme = theme;
  } catch (e) {
    /* 忽略：隐私模式下 localStorage 可能不可用 */
  }
})();
