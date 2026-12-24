(function () {
  var t = 'system';
  try { t = localStorage.getItem('dsketch:theme') || t; } catch (e) {}
  var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
