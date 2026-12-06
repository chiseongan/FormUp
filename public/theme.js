// 화면 모드. 'light' | 'dark' | 'auto'(기기 설정을 따라감). 고른 적이 없으면 라이트다. 첫 화면이 깜빡이지 않도록 먼저 불러온다.
(() => {
  const metas = [...document.querySelectorAll('meta[name=theme-color]')];
  const original = metas.map((m) => m.content);
  const get = () => { try { const t = localStorage.getItem('theme'); return t === 'dark' || t === 'auto' ? t : 'light'; } catch { return 'light'; } };
  const apply = () => {
    const t = get();
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = t;
    // 상단 표시줄 색도 맞춘다.
    metas.forEach((m, i) => { m.content = t === 'auto' ? original[i] : t === 'dark' ? '#1A1533' : '#FFFFFF'; });
  };
  window.formupTheme = {
    get,
    set(t) { try { localStorage.setItem('theme', t); } catch {} apply(); },
  };
  apply();
})();
