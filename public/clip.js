// 강의 1편의 시범 클립 플레이어. 측면·정면 두 방향, 슬로우와 한 프레임 이동, 핵심 포인트 카드.
// CSP 때문에 style 속성은 쓰지 않고, 위치는 스크립트로 정한다.
import { html, asset } from './ui.js';

export const clipPlayer = (clip) => html`<div class="clip" data-duration="${clip.duration}">
  <div class="views" role="group" aria-label="보는 방향">
    <button type="button" class="vw" data-view="side" aria-pressed="true">${clip.sideName ?? '측면'} <small>${clip.sideSub ?? '옆에서'}</small></button>
    <button type="button" class="vw" data-view="front" aria-pressed="false">${clip.frontName} <small>${clip.frontSub}</small></button>
  </div>
  <section class="cp paused" aria-label="시범 동작 영상">
    <video data-v="side" src="${asset(clip.side.src)}" poster="${asset(clip.side.poster)}" muted playsinline loop preload="auto"></video>
    <video data-v="front" src="${asset(clip.front.src)}" poster="${asset(clip.front.poster)}" muted playsinline loop preload="auto" hidden></video>
    <button type="button" class="tap" aria-label="재생 또는 일시정지"></button>
    <div class="hud" aria-hidden="true"><span class="tag view-tag">${clip.sideName ?? '측면'}</span><span class="tag clock">0.00초</span><span class="tag slow">슬로우</span></div>
    <span class="big" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="#1F1A1A"/></svg></span>
  </section>
  <section class="ctl" aria-label="재생 조작">
    <div class="scrub">
      <div class="marks">${clip.marks.map((m) => html`<button type="button" class="mk" data-t="${m.t}" aria-label="${m.label} 순간으로 이동"><span>${m.label}</span></button>`)}</div>
      <input type="range" class="bar" min="0" max="${clip.duration}" step="any" value="0" aria-label="재생 위치. 누른 채 천천히 끌면 느리게 볼 수 있어요">
      <div class="times"><span class="cur">0.00</span><span class="rate" aria-live="polite"></span><span class="dur">${clip.duration.toFixed(2)}</span></div>
    </div>
    <div class="crow">
      <div class="btns">
        <button type="button" class="ib back" aria-label="한 프레임 뒤로"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 5v14M19 5l-9 7 9 7z"/></svg></button>
        <button type="button" class="ib main pp" aria-label="재생"><svg class="pp-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg></button>
        <button type="button" class="ib fwd" aria-label="한 프레임 앞으로"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 5v14M5 5l9 7-9 7z"/></svg></button>
      </div>
      <div class="speeds" role="group" aria-label="재생 속도">${[0.25, 0.5, 1].map((s) => html`<button type="button" class="sp" data-s="${s}" aria-pressed="${s === 1}">${s}x</button>`)}</div>
      <button type="button" class="ib loop" aria-pressed="true" aria-label="반복 재생"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l3 3-3 3M20 5H8a4 4 0 0 0-4 4v1M7 22l-3-3 3-3M4 19h12a4 4 0 0 0 4-4v-1"/></svg></button>
    </div>
  </section>
  <section class="pts" aria-labelledby="pts-title">
    <h2 id="pts-title">핵심 포인트 ${clip.points.length}가지</h2>
    <p class="sub">누르면 그 장면에서 멈추고 설명이 펼쳐져요.</p>
    <ol>${clip.points.map((p, i) => html`<li class="pt" data-i="${i}">
      <button type="button" class="pt-h" data-i="${i}" aria-expanded="false"><span class="num">${i + 1}</span><h3>${p.title}</h3><span class="pt-t">${p.view === 'side' ? (clip.sideName ?? '측면') : clip.frontName} ${p.t.toFixed(2).replace(/0$/, '')}초</span></button>
      <div class="pt-b"><p>${p.body}</p><div class="miss"><b>자주 하는 실수</b> · ${p.miss}</div></div></li>`)}</ol>
    <small class="note">${clip.note}</small>
  </section>
</div>`;

// 화면을 그린 뒤 부른다. 같은 화면이 다시 그려지면 이전 것은 알아서 멈춘다.
export function initClip(clip) {
  const root = document.querySelector('.clip');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const vids = { side: $('[data-v=side]'), front: $('[data-v=front]') };
  let v = vids.side;
  const player = $('.cp'), bar = $('.bar'), scrub = $('.scrub'), rate = $('.rate'), pp = $('.pp'), ppIcon = $('.pp-icon');
  const marksEl = $('.marks'), ptsEl = $('.pts ol'), speedsEl = $('.speeds');
  const FRAME = 1 / 60;
  let D = clip.duration, speed = 1, wasPlaying = false, scrubbing = false, last = null, picked = null;
  const fmt = (t) => t.toFixed(2);
  const PLAY = '<path d="M7 4l13 8-13 8z" fill="currentColor"/>';
  const PAUSE = '<path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor"/>';
  const cards = () => [...ptsEl.querySelectorAll('.pt')];
  const mks = () => [...marksEl.querySelectorAll('.mk')];

  const placeMarks = () => { for (const el of mks()) el.style.left = `${(Number(el.dataset.t) / D) * 100}%`; };
  const paint = () => {
    const t = v.currentTime;
    if (!scrubbing) bar.value = t;
    bar.style.setProperty('--p', `${(t / D) * 100}%`);
    $('.cur').textContent = fmt(t);
    $('.clock').textContent = `${fmt(t)}초`;
    const near = clip.marks.findIndex((m) => Math.abs(m.t - t) < 0.12);
    mks().forEach((el, i) => el.classList.toggle('here', i === near));
    // 재생 중에는 지금 장면의 포인트를 표시한다.
    let on = -1;
    if (picked !== null && Math.abs(clip.points[picked].t - t) < 0.05) on = picked;
    else { picked = null; clip.points.forEach((p, i) => { if (t >= p.t - 0.15 && t < p.t + 0.45 && on === -1) on = i; }); }
    cards().forEach((c, i) => c.classList.toggle('on', i === on));
  };
  const loop = () => { if (!root.isConnected) return; paint(); requestAnimationFrame(loop); };
  const setState = () => {
    player.classList.toggle('paused', v.paused);
    player.classList.toggle('slowplay', !v.paused && speed < 1);
    ppIcon.innerHTML = v.paused ? PLAY : PAUSE;
    pp.setAttribute('aria-label', v.paused ? '재생' : '일시정지');
  };
  const toggle = () => { if (v.paused) v.play().catch(() => {}); else v.pause(); };
  // 끄는 동안 이전 이동이 끝나기 전에 새 요청을 쌓지 않고, 끝나면 가장 최근 위치로만 이동한다.
  let want = null;
  const seek = (t) => {
    t = Math.min(Math.max(t, 0), D - 0.001);
    if (v.seeking) want = t; else v.currentTime = t;
    paint();
  };

  for (const x of Object.values(vids)) {
    x.addEventListener('loadedmetadata', () => { if (x === v && x.duration) { D = x.duration; bar.max = D; $('.dur').textContent = fmt(D); placeMarks(); paint(); } });
    x.addEventListener('seeked', () => { if (x === v && want !== null) { const t = want; want = null; x.currentTime = t; } });
    x.addEventListener('play', () => { if (x === v) setState(); });
    x.addEventListener('pause', () => { if (x === v) setState(); });
  }
  // 방향을 바꿀 때 지금 시각, 배속, 반복, 재생 여부를 그대로 옮긴다.
  const setView = (name) => {
    const next = vids[name];
    root.querySelectorAll('.vw').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.view === name)));
    $('.view-tag').textContent = name === 'side' ? (clip.sideName ?? '측면') : clip.frontName;
    if (next === v) return;
    const t = v.currentTime, playing = !v.paused;
    next.currentTime = t; next.playbackRate = speed; next.loop = v.loop;
    v.pause(); v.hidden = true; next.hidden = false; v = next;
    if (playing) v.play().catch(() => {});
    setState(); paint();
  };
  root.querySelector('.views').addEventListener('click', (e) => { const b = e.target.closest('.vw'); if (b) setView(b.dataset.view); });

  const openCard = (k) => cards().forEach((c, i) => { c.classList.toggle('open', i === k); c.querySelector('.pt-h').setAttribute('aria-expanded', String(i === k)); });
  ptsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.pt-h'); if (!b) return;
    const i = Number(b.dataset.i), p = clip.points[i];
    if (cards()[i].classList.contains('open') && picked === i) { openCard(-1); return; }
    picked = i; openCard(i);
    setView(p.view); v.pause(); seek(p.t);
    const r = player.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) player.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });

  $('.tap').addEventListener('click', toggle);
  pp.addEventListener('click', toggle);
  $('.back').addEventListener('click', () => { v.pause(); seek(v.currentTime - FRAME); });
  $('.fwd').addEventListener('click', () => { v.pause(); seek(v.currentTime + FRAME); });
  const loopBtn = $('.loop');
  loopBtn.addEventListener('click', () => { const on = !v.loop; for (const x of Object.values(vids)) x.loop = on; loopBtn.setAttribute('aria-pressed', String(on)); });
  speedsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.sp'); if (!b) return;
    speed = Number(b.dataset.s);
    for (const x of Object.values(vids)) x.playbackRate = speed;
    speedsEl.querySelectorAll('.sp').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    setState();
  });
  marksEl.addEventListener('click', (e) => { const b = e.target.closest('.mk'); if (b) { v.pause(); seek(Number(b.dataset.t)); } });

  // 바를 누르고 끄는 동안은 멈추고, 손가락 위치대로 장면을 옮긴다. 끄는 속도를 배속으로 보여 준다.
  const start = () => {
    if (scrubbing) return;
    scrubbing = true; wasPlaying = !v.paused; v.pause();
    player.classList.add('scrubbing'); scrub.classList.add('on'); last = null;
  };
  const end = () => {
    if (!scrubbing) return;
    scrubbing = false; player.classList.remove('scrubbing'); scrub.classList.remove('on'); rate.textContent = '';
    if (wasPlaying) v.play().catch(() => {});
  };
  bar.addEventListener('pointerdown', start);
  bar.addEventListener('touchstart', start, { passive: true });
  bar.addEventListener('input', () => {
    if (!scrubbing) v.pause();
    const t = Number(bar.value), now = performance.now();
    if (last && now > last.at) {
      const r = Math.abs(t - last.t) / ((now - last.at) / 1000);
      rate.textContent = r < 0.02 ? '멈춤' : `약 ${r < 1 ? r.toFixed(2) : r.toFixed(1)}배`;
    }
    last = { t, at: now };
    seek(t);
  });
  for (const ev of ['pointerup', 'pointercancel', 'touchend', 'change']) bar.addEventListener(ev, end);

  placeMarks(); setState(); loop();
}
