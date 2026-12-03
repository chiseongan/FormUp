// 화면에서 함께 쓰는 도구와 홈 화면. 모든 값은 html 태그 함수를 거치며 이스케이프된다.
// CSP 때문에 style 속성은 쓰지 않는다.
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const render = (v) => {
  if (Array.isArray(v)) return v.map(render).join('');
  if (v instanceof Html) return v.s;
  return v === null || v === undefined || v === false ? '' : escape(v);
};
export const html = (strings, ...values) => new Html(strings.reduce((out, s, i) => out + render(values[i - 1]) + s));
export const won = (n) => `${n.toLocaleString('ko-KR')}원`;

// 선 아이콘. 아래 문자열은 이 파일의 상수만 쓴다.
const PATHS = {
  home: '<path d="M3 11l9-8 9 8M5 9.500V21h14V9.500"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  team: '<circle cx="9" cy="8" r="3.500"/><path d="M2 20c1-4 3-6 7-6s6 2 7 6M16 5a3.500 3.500 0 010 6M18 14c2 1 3 3 4 6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
  video: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="M15 10l6-3v10l-6-3z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  repeat: '<path d="M4 11a8 8 0 0114-4l2 2M20 4v5h-5M20 13a8 8 0 01-14 4l-2-2M4 20v-5h5"/>',
  soccer: '<circle cx="12" cy="12" r="9"/><path d="M12 8l4 3-1.500 4.500h-5L8 11zM12 8V3M16 11l4.500-2M14.500 15.500L17 20M9.500 15.500L7 20M8 11L3.500 9"/>',
  baseball: '<circle cx="12" cy="12" r="9"/><path d="M6 5.500c3 3 3 10 0 13M18 5.500c-3 3-3 10 0 13"/>',
  basketball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M6 5.500c3 3 3 10 0 13M18 5.500c-3 3-3 10 0 13"/>',
};
export const icon = (name) => new Html(`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ''}</svg>`);

// 동작을 점과 선으로 보여 주는 그림 (장식용). 모든 썸네일은 같은 배경과 구도를 쓴다.
const POSES = {
  soccer: { head: [150, 38], lines: 'M147 56l-6 40M145 64l-28 16-10 20M146 64l28 12 22-8M141 96l-16 30-4 26M141 96l30 22 30 10', ball: [222, 142, 12] },
  baseball: { head: [152, 40], lines: 'M150 58l-4 42M148 66l30 6 22-16M148 66l6 20 36-24M146 100l-30 24-12 28M146 100l24 22 8 30M190 66l44-34', ball: [250, 62, 7] },
  basketball: { head: [150, 54], lines: 'M150 72v40M150 80l24 2 8-30M150 80l-20 6 22-34M150 112l-18 20 4 24M150 112l18 18-2 28', ball: [182, 34, 14] },
};
export const poseArt = (sport = 'soccer') => {
  const { head: [hx, hy], lines, ball: [bx, by, r] } = POSES[sport];
  return new Html(`<svg class="pose" viewBox="0 0 320 180" aria-hidden="true">
  <rect width="320" height="180" fill="#13203F"/>
  <path d="M0 160H320M100 160a60 14 0 01120 0" fill="none" stroke="#2C3D66" stroke-width="2"/>
  <path d="${lines}" fill="none" stroke="#7EA2FF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="${hx}" cy="${hy}" r="11" fill="#fff"/><circle cx="${bx}" cy="${by}" r="${r}" fill="#F07A3A"/>
</svg>`);
};

// 촬영 준비 3단계와 화면 구도 그림
const step = (body) => new Html(`<svg class="guide-art" viewBox="0 0 120 80" fill="none" stroke="#2457E6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`);
export const shootGuide = (camera) => html`<ol class="setup">
  <li class="card">${step('<rect x="48" y="14" width="24" height="42" rx="4"/><path d="M60 56v14M44 70h32"/>')}<strong>1. 휴대폰 세우기</strong><span>흔들리지 않게 고정해요</span></li>
  <li class="card">${step('<rect x="8" y="24" width="14" height="26" rx="3"/><circle cx="102" cy="22" r="7"/><path d="M102 31v22l-8 16M102 53l8 16"/><path d="M30 62h56" stroke-dasharray="4 8"/>')}<strong>2. ${camera.distance} 떨어지기</strong><span>${camera.rule} 들어와요</span></li>
  <li class="card">${step('<circle cx="60" cy="14" r="8"/><path d="M60 24v26l-6 24M60 50l12 22M60 32l16 12"/>')}<strong>3. ${camera.view}으로 서기</strong><span>몸의 옆이 보이게 서요</span></li>
</ol>
<figure class="frame">
  ${new Html('<svg viewBox="0 0 320 180" role="img" aria-label="화면 안에 머리부터 발끝까지 들어오게 서는 예"><rect width="320" height="180" fill="#13203F"/><path d="M24 44V24h30M266 24h30v20M296 136v20h-30M54 156H24v-20" fill="none" stroke="#fff" stroke-width="3"/><g fill="none" stroke="#7EA2FF" stroke-width="3" stroke-dasharray="6 6" stroke-linejoin="round"><circle cx="160" cy="40" r="14"/><path d="M142 60h36l12 42-12 4-7-24 3 76h-16l-3-50-3 50h-16l3-76-7 24-12-4z"/></g></svg>')}
  <figcaption>이렇게 머리부터 발끝까지 보이면 좋아요</figcaption>
</figure>`;

const heading = (small, title) => html`<div class="heading"><span>${small}</span><h2>${title}</h2></div>`;

export const sportRows = (catalog) => html`${catalog.sports.map((sport) => html`
  <section class="shelf ${sport.id}">
    <h3>${icon(sport.id)} ${sport.name}</h3>
    <div class="row-scroll">${catalog.skills.filter((s) => s.sport === sport.id).map((s) => html`
      <a class="skill-card" href="#/skill/${s.id}">${poseArt(sport.id)}<strong>${s.name}</strong>
        <span class="sub">강의 ${s.lessons.length}편${s.ai && ' · AI 분석 예정'}</span></a>`)}</div>
  </section>`)}`;

const bar = (label, score, tone, word) => html`<div class="score-row">
  <span>${label}</span><strong class="${tone}">${score} ${word}</strong>
  <progress class="bar ${tone}" value="${score}" max="100" aria-label="${label}"></progress>
</div>`;

// 실제 채점 결과가 아니다. 반드시 "예시 화면" 표시와 함께 보여 준다.
const sampleReport = () => html`<div class="card hero-card">
  <div class="row"><strong>축구 · 인사이드 패스 · 5회</strong><span class="tag">예시 화면</span></div>
  ${poseArt()}
  <div class="row start"><div class="ring fill">78<small>/100</small></div><span class="chip good">지난번보다 +9점</span></div>
  ${bar('디딤발 위치', 92, 'good', '잘함')}
  ${bar('발목 고정', 64, 'fix', '고칠 점')}
  ${bar('임팩트 후 팔로스루', 80, 'ok', '좋음')}
  <div class="next"><strong>다음 도전 · 발목 고정</strong>
    <p>공에 닿는 순간 발목이 풀려요. 발끝을 살짝 들고 단단히 고정해 보세요.</p></div>
</div>`;

const priceTeaser = (catalog) => html`<div class="grid three">${Object.entries(catalog.plans).map(([id, p]) => html`
  <div class="card plan ${id === 'pro' && 'featured'}">
    <h3>${p.name} ${id === 'pro' && html`<span class="badge">추천</span>`}</h3>
    <p class="price">월 ${won(p.monthly)}</p>
    <p class="sub">${p.allLessons ? '전 종목 강의' : '기술별 첫 강의'} · AI 분석 월 ${p.analyses}회(준비 중)</p>
    <a class="button ${id !== 'pro' && 'secondary'}" href="#/pricing">자세히 보기</a>
  </div>`)}</div>`;

export const landing = (catalog) => html`
  <section class="hero">
    <div>
      <span class="chip">축구 · 야구 · 농구 기본기</span>
      <h1>보고, 찍고,<br>점수로 성장하는<br>기본기 수업</h1>
      <p>강의에서 배운 체크포인트가 그대로 채점 기준이 됩니다.<br>AI 점수 기능은 준비 중이며, 리포트는 예시 화면입니다.</p>
      <div class="actions">
        <a class="button" href="#/signup">무료로 시작하기</a>
        <button class="secondary" data-action="sample">샘플 리포트 보기</button>
      </div>
      <p><a href="#/login">이미 계정이 있어요 · 로그인</a></p>
    </div>
    <div id="sample">${sampleReport()}</div>
  </section>

  ${heading('연습 흐름', '이렇게 연습해요')}
  <ol class="steps">
    <li class="card"><b>${icon('play')}</b><small>STEP 1</small><strong>보고 배우기</strong><span>기술별 짧은 강의 (영상 준비 중)</span></li>
    <li class="card"><b>${icon('camera')}</b><small>STEP 2</small><strong>따라 하고 찍기</strong><span>촬영 가이드대로 연습</span></li>
    <li class="card"><b>${icon('chart')}</b><small>STEP 3</small><strong>점수 받기</strong><span>AI 채점은 준비 중</span></li>
    <li class="card"><b>${icon('repeat')}</b><small>STEP 4</small><strong>다시 도전</strong><span>필요한 강의를 다시 보기</span></li>
  </ol>

  ${heading('강의', `종목별 기본기 ${catalog.skills.length}개`)}
  ${sportRows(catalog)}

  ${heading('안전', '학부모님이 안심할 수 있도록')}
  <div class="grid three">
    <div class="card trust">${icon('shield')}<strong>보호자 동의</strong><p class="sub">만 14세 미만은 법정대리인이 동의해야 프로필을 만들 수 있습니다.</p></div>
    <div class="card trust">${icon('video')}<strong>영상은 필요한 것만</strong><p class="sub">코치 리뷰에 동의하고 올린 영상만 저장합니다. 소리와 촬영 위치는 지우고 ${catalog.video?.days ?? 90}일 뒤 삭제합니다.</p></div>
    <div class="card trust">${icon('trash')}<strong>언제든 삭제</strong><p class="sub">동의 철회, 프로필과 계정 삭제를 직접 할 수 있습니다.</p></div>
  </div>

  ${heading('가격', '요금제')}
  ${priceTeaser(catalog)}

  <section class="banner">
    <div><h2>오늘 기본기 하나부터</h2><p>기술별 첫 강의는 무료로 볼 수 있습니다.</p></div>
    <a class="button" href="#/signup">무료로 시작하기</a>
  </section>`;

// 한국 날짜(YYYY-MM-DD)
export const kstDay = (ago = 0) => new Date(Date.now() + 9 * 3600e3 - ago * 24 * 3600e3).toISOString().slice(0, 10);

// 최근 7일 중 2일까지 쉬어도 이어진 것으로 보고, 이어진 기간의 연습한 날 수를 센다.
export function streakOf(days, today = kstDay) {
  let count = 0;
  const rests = [];
  // 오늘은 아직 지나지 않았으므로 쉰 날로 치지 않는다.
  for (let ago = days.has(today()) ? 0 : 1; ago < 366; ago += 1) {
    if (days.has(today(ago))) count += 1;
    else {
      rests.push(ago);
      if (rests.filter((r) => r > ago - 7).length > 2) break;
    }
  }
  return count;
}

export function memberHome({ catalog, profile, dash }) {
  const days = new Set(dash.submissions.map((s) => s.day));
  const streak = streakOf(days);
  const byId = (id) => catalog.skills.find((s) => s.id === id);
  const mission = dash.assignments.find((a) => !a.submitted);
  const recent = [...dash.submissions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const learning = dash.progress.find((p) => p.done.length && p.done.length < byId(p.skillId).lessons.length);

  // 오늘 할 일은 하나만: 클럽 과제 → 보던 강의 → 최근 연습한 기술 → 첫 기술
  let todo;
  if (mission) todo = { skill: byId(mission.skillId), label: '클럽 과제', href: `#/shoot/${mission.skillId}`, action: '연습하러 가기' };
  else if (learning) {
    const skill = byId(learning.skillId);
    const next = skill.lessons.find((l) => !learning.done.includes(l.no));
    todo = { skill, label: `이어서 하기 · ${next.no}편 ${next.title}`, href: `#/skill/${skill.id}/${next.no}`, action: '이어서 보기', progress: learning.done.length };
  } else if (recent) todo = { skill: byId(recent.skillId), label: '다시 연습하기', href: `#/shoot/${recent.skillId}`, action: '연습하러 가기' };
  else todo = { skill: catalog.skills[0], label: '첫 강의', href: `#/skill/${catalog.skills[0].id}`, action: '보러 가기' };

  return html`<div class="column">
    <h1>${profile.name}, 오늘의 연습이에요</h1>
    <div class="card today">
      ${poseArt(todo.skill.sport)}
      <span class="label">${todo.label}</span>
      <h2>${todo.skill.name}</h2>
      ${todo.progress && html`<progress class="bar" value="${todo.progress}" max="${todo.skill.lessons.length}" aria-label="강의 진도"></progress>`}
      <a class="button wide" href="${todo.href}">${todo.action}</a>
    </div>
    <div class="card greet">
      <h2>${streak ? `${streak}일째 이어 가는 중이에요` : '오늘부터 시작해 볼까요?'}</h2>
      <p>일주일에 이틀은 쉬어도 이어져요.</p>
      <ol class="week" aria-label="최근 7일 연습">${[6, 5, 4, 3, 2, 1, 0].map((ago) => html`
        <li class="${days.has(kstDay(ago)) && 'on'}"><span>${'일월화수목금토'[new Date(kstDay(ago)).getUTCDay()]}</span><small>${days.has(kstDay(ago)) ? '연습' : ago ? '휴식' : '오늘'}</small></li>`)}</ol>
    </div>
    <div class="quick">${catalog.sports.map((sport) => html`
      <a class="${sport.id}" href="#/lessons">${icon(sport.id)}<span>${sport.name}</span></a>`)}</div>
    ${recent && html`<a class="card link-card" href="#/report/${recent.id}">
      <span class="sub">최근 연습</span><strong>${recent.skillName} · ${recent.reps}회</strong>
      <span class="sub">${recent.day} · 점수 분석 준비 중</span></a>`}
  </div>`;
}
