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

// 자세를 점과 선으로 보여 주는 그림 (장식용)
export const poseArt = () => new Html(`<svg class="pose" viewBox="0 0 320 160" aria-hidden="true">
  <rect width="320" height="160" fill="#13203F"/>
  <path d="M0 132H320M160 132a56 18 0 01112 0M40 132l30-40h50" fill="none" stroke="#2C3D66" stroke-width="2"/>
  <g fill="none" stroke="#7EA2FF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M150 48l-6 40M148 56l-30 16-10 22M149 56l30 10 24-8M144 88l-18 24-4 22M144 88l30 18 30 8"/></g>
  <g fill="#fff"><circle cx="153" cy="30" r="11"/><circle cx="118" cy="72" r="4"/><circle cx="179" cy="66" r="4"/><circle cx="144" cy="88" r="4"/><circle cx="126" cy="112" r="4"/><circle cx="174" cy="106" r="4"/></g>
  <g class="ball"><circle cx="204" cy="114" r="7" fill="#F07A3A"/><circle cx="222" cy="124" r="12" fill="#fff"/></g>
</svg>`);

const heading = (small, title) => html`<div class="heading"><span>${small}</span><h2>${title}</h2></div>`;

export const sportCards = (catalog) => html`<div class="grid three">${catalog.sports.map((sport) => html`
  <section class="card sport ${sport.id}">
    <div class="sport-head">${icon(sport.id)}<h3>${sport.name}</h3><span>기술 ${catalog.skills.filter((s) => s.sport === sport.id).length}개</span></div>
    <div class="chips">${catalog.skills.filter((s) => s.sport === sport.id).map((s) => html`
      <a class="chip" href="#/skill/${s.id}">${s.name}${s.ai && html`<em>AI 예정</em>`}</a>`)}</div>
  </section>`)}</div>`;

const bar = (label, score, tone, word) => html`<div class="score-row">
  <span>${label}</span><strong class="${tone}">${score} ${word}</strong>
  <progress class="bar ${tone}" value="${score}" max="100" aria-label="${label}"></progress>
</div>`;

// 실제 채점 결과가 아니다. 반드시 "예시 화면" 표시와 함께 보여 준다.
const sampleReport = () => html`<div class="card hero-card">
  <div class="row"><strong>축구 · 인사이드 패스 · 5회</strong><span class="tag">예시 화면</span></div>
  ${poseArt()}
  <div class="row start"><div class="ring">78<small>/100</small></div><span class="chip good">지난번보다 +9점</span></div>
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
        <a class="button" href="#/login">무료로 시작하기</a>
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
  ${sportCards(catalog)}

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
    <a class="button" href="#/login">무료로 시작하기</a>
  </section>`;

// 한국 날짜(YYYY-MM-DD)
const kstDay = (ago = 0) => new Date(Date.now() + 9 * 3600e3 - ago * 24 * 3600e3).toISOString().slice(0, 10);

export function memberHome({ catalog, usage, profile, dash }) {
  const days = new Set(dash.submissions.map((s) => s.day));
  // 오늘 아직 연습하지 않았으면 어제까지의 연속 기록을 보여 준다.
  let streak = 0;
  for (let ago = days.has(kstDay()) ? 0 : 1; days.has(kstDay(ago)); ago += 1) streak += 1;
  const mission = dash.assignments.find((a) => !a.submitted);
  const recent = [...dash.submissions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const learning = dash.progress.find((p) => {
    const skill = catalog.skills.find((s) => s.id === p.skillId);
    return p.done.length && p.done.length < skill.lessons.length;
  });
  const skill = learning && catalog.skills.find((s) => s.id === learning.skillId);

  return html`<div class="column">
    <div class="card greet">
      <h1>${streak ? `${profile.name}, ${streak}일 연속 연습 중!` : `${profile.name}, 오늘 연습해 볼까요?`}</h1>
      <p>이번 달 분석 ${usage.used} / ${usage.limit}회 사용</p>
      <ol class="week" aria-label="최근 7일 연습">${[6, 5, 4, 3, 2, 1, 0].map((ago) => html`
        <li class="${days.has(kstDay(ago)) && 'on'}"><span>${'일월화수목금토'[new Date(kstDay(ago)).getUTCDay()]}</span><span class="sr">${days.has(kstDay(ago)) ? '연습함' : '쉼'}</span></li>`)}</ol>
    </div>
    ${mission ? html`<div class="card mission">
        <span class="label">오늘의 미션 · 클럽 과제</span>
        <h2>${mission.skillName}</h2>
        <a class="button" href="#/skill/${mission.skillId}">연습하러 가기</a>
      </div>`
      : html`<a class="button wide" href="#/record">${icon('camera')} 연습 시작하기</a>`}
    <div class="quick">${catalog.sports.map((sport) => html`
      <a class="${sport.id}" href="#/lessons">${icon(sport.id)}<span>${sport.name}</span></a>`)}</div>
    ${recent && html`<a class="card link-card" href="#/report/${recent.id}">
      <span class="sub">최근 연습</span><strong>${recent.skillName} · ${recent.reps}회</strong>
      <span class="sub">${recent.day} · 점수 분석 준비 중</span></a>`}
    ${skill && html`<a class="card link-card" href="#/skill/${skill.id}">
      <span class="sub">이어서 배우기</span><strong>${skill.name} ${learning.done.length}/${skill.lessons.length}</strong>
      <progress class="bar" value="${learning.done.length}" max="${skill.lessons.length}"></progress></a>`}
  </div>`;
}
