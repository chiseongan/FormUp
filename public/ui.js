// 화면에서 함께 쓰는 도구와 홈 화면. 모든 값은 html 태그 함수를 거치며 이스케이프된다.
// CSP 때문에 style 속성은 쓰지 않는다.
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const render = (v) => {
  if (Array.isArray(v)) return v.map(render).join('');
  if (v instanceof Html) return v.s;
  return v === null || v === undefined || v === false ? '' : escape(v);
};
// 서버가 주는 /lessons/... 주소를 현재 페이지 기준으로 바꾼다. 하위 경로(GitHub Pages)에서도 열리게 한다.
export const asset = (path) => path.replace(/^\//, './');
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
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.200 4.200l2.100 2.100M17.700 17.700l2.100 2.100M2 12h3M19 12h3M4.200 19.800l2.100-2.100M17.700 6.300l2.100-2.100"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  repeat: '<path d="M4 11a8 8 0 0114-4l2 2M20 4v5h-5M20 13a8 8 0 01-14 4l-2-2M4 20v-5h5"/>',
  soccer: '<circle cx="12" cy="12" r="9"/><path d="M12 8l4 3-1.500 4.500h-5L8 11zM12 8V3M16 11l4.500-2M14.500 15.500L17 20M9.500 15.500L7 20M8 11L3.500 9"/>',
  baseball: '<circle cx="12" cy="12" r="9"/><path d="M6 5.500c3 3 3 10 0 13M18 5.500c-3 3-3 10 0 13"/>',
  basketball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M6 5.500c3 3 3 10 0 13M18 5.500c-3 3-3 10 0 13"/>',
};
export const icon = (name) => new Html(`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ''}</svg>`);

// 기술마다 다른 동작 그림 (장식용). head: 머리, body: 몸, balls: 공, prop: 골대·콘 같은 도구, path: 공이나 몸이 가는 길
const cone = (x) => `M${x - 9} 160l9-22 9 22z`;
const hoop = 'M286 20v70M286 52h-30M232 52h24M236 52l5 18h12l3-18';
const POSES = {
  'soccer.inside_pass': { head: [106, 42], body: 'M108 54l10 46M110 66l-32 10M110 66l28 14M118 100l-14 30-2 30M118 100l30 20 14 28', balls: [[176, 150, 10]], path: 'M192 150h96' },
  'soccer.instep_kick': { head: [96, 46], body: 'M100 58l14 42M102 66l-34 6M102 66l32-12M114 100l-16 30-6 30M114 100l40 12 30-16', balls: [[212, 82, 10]], path: 'M226 72q30-22 62-24' },
  'soccer.inside_trap': { head: [118, 44], body: 'M118 56l4 46M118 68l-30 12M118 68l30 12M122 102l-10 28-6 30M122 102l30 10 6 30', balls: [[182, 134, 10]], path: 'M290 84q-50-10-98 44' },
  'soccer.outside_dribble': { head: [100, 40], body: 'M102 52l10 46M104 64l-22 24M104 64l30 14M112 98l-24 26-14 30M112 98l30 18-4 42', balls: [[170, 150, 10]], path: 'M186 150q20-30 40 0t40 0', prop: cone(222) + cone(280) },
  'soccer.scissors': { head: [160, 38], body: 'M160 50v48M160 64l-34 4M160 64l34 4M160 98l-36 24-6 36M160 98l26 28 22 30', balls: [[156, 150, 10]], path: 'M128 140q30-34 62-4M190 136l1-14M190 136l-14-1' },
  'baseball.batting': { head: [140, 46], body: 'M140 58l4 46M140 70l24 8 12-24M144 104l-30 26-6 30M144 104l32 24 10 32', balls: [[262, 76, 7]], prop: 'M176 54l-44-34', path: 'M252 77h-46' },
  'baseball.overhand_throw': { head: [152, 44], body: 'M150 56l-6 46M148 68l-32 2-2-28M148 68l36 6 26-4M144 102l-28 26-14 30M144 102l38 22 4 36', balls: [[114, 34, 7]], path: 'M128 24q80-26 160 30' },
  'baseball.pitching': { head: [150, 36], body: 'M150 48v50M150 62l-24 14 22 6M150 62l26 12-22 8M150 98l-2 32v30M150 98l36 4-6 30', balls: [[152, 82, 7]], prop: 'M96 160h108l-14 10h-80z' },
  'baseball.grounder': { head: [132, 80], body: 'M140 90l30 22M146 94l32 24 30 22M146 94l-4 34 26 16M170 112l-40 16-8 32M170 112l24 20-4 28', balls: [[236, 150, 7]], prop: 'M204 136q18 2 14 22', path: 'M298 150q-14-26-28 0t-24 0' },
  'baseball.fly_ball': { head: [146, 56], body: 'M144 68l-4 44M144 78l26-18 14-26M144 80l-28 18M140 112l-22 22-4 26M140 112l24 22 8 26', balls: [[216, 20, 7]], prop: 'M178 36q4-16 18-8', path: 'M296 74q-24-66-68-56' },
  'basketball.jump_shot': { head: [150, 46], body: 'M150 58v42M150 68l24 4 6-32M150 68l12-10 14-18M150 100l-12 24 4 24M150 100l16 22-4 26', balls: [[188, 30, 12]], prop: hoop, path: 'M196 18q30-18 46 24' },
  'basketball.layup': { head: [176, 40], body: 'M174 52l-12 42M172 62l26-4 20-22M170 64l-30 12M162 94l28 10-4 30M162 94l-26 24-30 6', balls: [[224, 30, 12]], prop: hoop, path: 'M40 160q40-6 62-24' },
  'basketball.chest_pass': { head: [106, 44], body: 'M106 56v48M106 70l18 14 30-8M106 72l10 22 38-12M106 104l-20 28-10 28M106 104l26 24 6 32', balls: [[170, 76, 12]], path: 'M190 76h96M286 76l-12-8M286 76l-12 8' },
  'basketball.one_hand_dribble': { head: [140, 62], body: 'M140 74l6 40M142 84l-30 14-10 20M142 84l34 12 12 18M146 114l-40 18-10 28M146 114l40 16 10 30', balls: [[196, 128, 12]], path: 'M196 144l-48 14-50-24M98 134l2 14M98 134l14 2' },
  'basketball.two_hand_dribble': { head: [140, 62], body: 'M140 74l6 40M142 84l-30 14-10 20M142 84l34 12 12 18M146 114l-40 18-10 28M146 114l40 16 10 30', balls: [[196, 128, 12]], path: 'M196 144l-48 14-50-24M98 134l2 14M98 134l14 2' },
};
export const poseArt = (skillId) => {
  const { head: [hx, hy], body, balls, prop = '', path = '' } = POSES[skillId];
  return new Html(`<svg class="pose" viewBox="0 0 320 180" aria-hidden="true">
  <rect width="320" height="180" fill="#1F1A1A"/><path d="M0 160H320" stroke="#46598A" stroke-width="2"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${prop}" stroke="#9FB0D6" stroke-width="3"/><path d="${path}" stroke="#F2C14E" stroke-width="3" stroke-dasharray="5 7"/><path d="${body}" stroke="#fff" stroke-width="5"/></g>
  <circle cx="${hx}" cy="${hy}" r="11" fill="#fff"/>${balls.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#F07A3A"/>`).join('')}
</svg>`);
};

// 촬영 준비 3단계와 화면 구도 그림
const step = (body) => new Html(`<svg class="guide-art" viewBox="0 0 120 80" fill="none" stroke="#7F1D2D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`);
export const shootGuide = (camera) => html`<ol class="setup">
  <li class="card">${step('<rect x="48" y="14" width="24" height="42" rx="4"/><path d="M60 56v14M44 70h32"/>')}<strong>1. 휴대폰 세우기</strong><span>흔들리지 않게 고정해요</span></li>
  <li class="card">${step('<rect x="8" y="24" width="14" height="26" rx="3"/><circle cx="102" cy="22" r="7"/><path d="M102 31v22l-8 16M102 53l8 16"/><path d="M30 62h56" stroke-dasharray="4 8"/>')}<strong>2. ${camera.distance} 떨어지기</strong><span>${camera.rule} 들어와요</span></li>
  <li class="card">${step('<circle cx="60" cy="14" r="8"/><path d="M60 24v26l-6 24M60 50l12 22M60 32l16 12"/>')}<strong>3. ${camera.view}으로 서기</strong><span>몸의 옆이 보이게 서요</span></li>
</ol>
<figure class="frame">
  ${new Html('<svg viewBox="0 0 320 180" role="img" aria-label="화면 안에 머리부터 발끝까지 들어오게 옆으로 선 예"><rect width="320" height="180" fill="#1F1A1A"/><path d="M24 44V24h30M266 24h30v20M296 136v20h-30M54 156H24v-20" fill="none" stroke="#fff" stroke-width="3"/><g fill="none" stroke="#93B0F5" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><circle cx="158" cy="38" r="13" fill="#93B0F5" stroke="none"/><path d="M168 34l9 6-9 4z" fill="#93B0F5" stroke="none"/><path d="M156 58l-2 44M156 66l10 24 20 10M154 102l16 28-2 26h16M154 102l-10 30-12 24h16"/></g></svg>')}
  <figcaption>이렇게 머리부터 발끝까지 보이면 좋아요</figcaption>
</figure>`;

// 강의 상세의 본문. 사진 카드가 있으면 옆으로 넘기고, 없으면 준비 중이라고 알린다.
export const lessonStage = (skill, lesson) => {
  const cards = lesson.cards ?? [];
  if (!cards.length) return html`<div class="player">${poseArt(skill.id)}<span>사진 카드 준비 중</span></div>`;
  return html`<div class="stage" aria-label="${lesson.no}편 사진 카드">
    <div class="cards-track" tabindex="0">${cards.map((c, i) => html`<figure>
      <img src="${asset(c.src)}" alt="${c.caption}" loading="${i ? 'lazy' : 'eager'}"><figcaption>${c.caption}</figcaption></figure>`)}</div>
    ${cards.length > 1 && html`<div class="cards-nav">
      <button class="secondary small" data-action="cardMove" data-dir="-1" aria-label="이전 카드">‹</button>
      <span class="cards-count" aria-live="polite">1 / ${cards.length}</span>
      <button class="secondary small" data-action="cardMove" data-dir="1" aria-label="다음 카드">›</button></div>`}
  </div>`;
};

// 연습 기록을 남길 수 있거나 시범 클립이 있는 기술은 열린 것으로 본다.
const isOpen = (s) => s.ai || s.lessons.some((l) => l.clip);
export const sportRows = (catalog) => html`${catalog.sports.map((sport) => html`
  <section class="shelf ${sport.id}">
    <h3>${icon(sport.id)} ${sport.name}</h3>
    <div class="row-scroll">${[...catalog.skills.filter((s) => s.sport === sport.id)].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a))).map((s) => html`
      <a class="skill-card ${!isOpen(s) && 'soon'}" href="#/skill/${s.id}">${poseArt(s.id)}<strong>${s.name}</strong>
        <span class="sub">${isOpen(s) ? s.hook : '곧 열려요'}</span></a>`)}</div>
  </section>`)}`;

// 종목 탭 + 기술 목록. 홈, 강의 목록, 연습할 기술 고르기가 함께 쓴다.
export const skillExplorer = (catalog, { progress = [], sel, title, practice = false, count = false }) => {
  const pick = sel ?? catalog.sports[0].id;
  const skills = (sport) => [...catalog.skills.filter((s) => s.sport === sport && (!practice || s.ai))].sort((x, y) => Number(isOpen(y)) - Number(isOpen(x)));
  return html`<section class="explore" aria-label="${title}">
    <div class="row"><h2>${title}</h2><span class="sub">${practice ? '연습 기록을 남길 수 있는 기술' : '종목마다 1편 시범 클립'}</span></div>
    <div class="sport-tabs" role="tablist">${catalog.sports.map((sport) => html`
      <button role="tab" class="${sport.id}" aria-selected="${sport.id === pick}" data-action="tab" data-tab="${sport.id}">${icon(sport.id)}${sport.name}${count && ` (${skills(sport.id).length})`}</button>`)}</div>
    ${catalog.sports.map((sport) => html`<div class="skill-list" data-panel="${sport.id}" ${sport.id !== pick && 'hidden'}>
      ${count && html`<div class="hook-chips" aria-label="고민으로 바로 찾기"><button class="chip" aria-pressed="true" data-action="hook" data-hook="" data-panel="${sport.id}">전체 ${skills(sport.id).length}개</button>
        ${[...new Set(skills(sport.id).filter(isOpen).map((s) => s.hook))].map((h) => html`<button class="chip" aria-pressed="false" data-action="hook" data-hook="${h}" data-panel="${sport.id}">${h}</button>`)}</div>`}
      ${skills(sport.id).map((s) => {
        const done = progress.find((p) => p.skillId === s.id)?.done.length ?? 0;
        return practice
          ? html`<a class="card skill-row" href="#/shoot/${s.id}"><span class="hook">${s.hook}</span><span class="n">연습 시작 ›</span>
              <strong>${s.name}</strong><span class="steps">${s.camera.view} · ${s.camera.distance}</span></a>`
          : html`<a class="card skill-row ${!isOpen(s) && 'soon'}" data-hook="${s.hook}" href="#/skill/${s.id}">
              <span class="hook">${s.hook}</span><span class="n">${isOpen(s) ? `${done}/${s.lessons.length}편` : '곧 열려요'}</span>
              <strong>${s.name}</strong><span class="steps">${icon('user')}${s.checkpoints.length}동작</span></a>`;
      })}</div>`)}
  </section>`;
};

// 요금제마다 무엇이 다른지. 첫 화면과 요금제 화면이 함께 쓴다.
export const PLAN_COPY = {
  free: { for: '기술마다 1편씩 둘러보고 연습 기록', more: '요금제 비교하기' },
  basic: { for: '기술마다 6편 목록과 연습 기록', more: '베이직 살펴보기' },
  pro: { for: '베이직에 최근 7일 주간 요약까지', more: '프로 살펴보기' },
};
// 지금 쓸 수 있는 것과 출시 예정인 것을 나눠 적는다.
export const planFeatures = (p) => html`
  <p class="when">지금 쓸 수 있어요</p>
  <ul>
    <li>${p.allLessons ? '기술마다 6편의' : '기술마다 1편의'} 제목과 확인할 동작</li>
    <li>기술마다 1편의 시범 클립 (측면·정면, 슬로우)</li>
    <li>연습 횟수와 메모 기록</li>
    ${p.report && html`<li>최근 7일 주간 요약</li>`}
  </ul>
  <p class="when">출시 예정</p>
  <ul class="sub">${p.allLessons && html`<li>2~6편 강의 영상</li>`}<li>AI 분석 월 ${p.analyses}회</li></ul>`;

// 로그인 전 첫 화면: 소개 → 기술 띠 → 고민 → 사용법 → 약속 → 종목 → 질문 → 요금제와 가입
export const landing = (catalog) => {
  const worries = [
    ['레슨 시간에 맞춰 다니기 어려워요', '원하는 시간에 강의 목록을 열고 연습해요.'],
    ['레슨비가 부담스러워요', '무료로 시작하고, 필요할 때 요금제를 골라요.'],
    ['누군가 앞에서 배우기 망설여져요', '혼자 편한 곳에서 동작을 확인하며 익혀요.'],
  ];
  const names = catalog.skills.map((s) => html`<span>${s.name}</span>`);
  const sample = catalog.skills.find((s) => s.id === 'basketball.jump_shot');
  const clipCount = catalog.skills.reduce((n, s) => n + s.lessons.filter((l) => l.clip).length, 0);
  const sampleClip = sample.lessons.find((l) => l.clip)?.clip;
  const features = [
    ['강의', '동작을 하나씩 나눠 배워요', '기술마다 확인할 동작을 정하고, 순서대로 강의 목록을 만들었어요.', html`
      <ol class="mock-list">${sample.lessons.slice(0, 4).map((l) => html`<li><b>${l.no}</b>${l.title}</li>`)}</ol>`],
    ['연습', '내가 편한 곳에서 따라 해요', '휴대폰을 어디에 두고 어느 쪽으로 서야 하는지 그림으로 알려 드려요.', shootGuide(sample.camera)],
    ['기록', '기록하고 다시 배워요', '횟수와 어려웠던 점을 남기고, 필요한 강의를 다시 찾아봐요.', html`
      <dl class="mock-log"><div><dt>기술</dt><dd>${sample.name}</dd></div><div><dt>연습 횟수</dt><dd>20회</dd></div><div><dt>메모</dt><dd>팔꿈치가 자꾸 벌어져요</dd></div></dl>`],
  ];
  const faq = [
    ['운동을 처음 해도 괜찮나요?', '네. 공 잡는 법, 서는 법 같은 기본 동작부터 나눠 놓았어요.'],
    ['강의 영상을 바로 볼 수 있나요?', '기술마다 1편은 5초짜리 시범 클립을 볼 수 있어요. 측면·정면 두 방향이고, 슬로우로 돌려 볼 수 있어요. 2편부터는 제목과 확인할 동작만 있고 영상은 출시 예정이에요. 클립은 시험용 선 그림이고, 강의 내용은 코치 검토 전 초안이에요.'],
    ['AI가 자세를 분석해 주나요?', '아직 준비 중이에요. 분석하지 않은 점수는 보여 드리지 않아요.'],
    ['누가 가입할 수 있나요?', '만 14세 이상이면 누구나 가입할 수 있고, 가입은 무료예요.'],
    ['앱으로 설치할 수 있나요?', '휴대폰 브라우저에서 홈 화면에 추가하면 앱처럼 쓸 수 있어요.'],
  ];
  return html`<div class="landing">
  <section class="slide intro">
    <div class="hero-text">
    <p class="eyebrow">스포츠 기본기 배우기</p>
    <h1>폼업</h1>
    <p class="lead">배워 보고 싶은 스포츠, 기본기부터 동작 하나씩 익혀요.<br>지금은 축구, 야구, 농구를 배울 수 있어요.</p>
    <div class="actions"><a class="button" href="#/signup">무료로 시작하기</a><a class="button secondary" href="#/lessons">강의 둘러보기</a></div>
    <p class="sub">시험 버전이에요. 기술마다 1편은 시범 클립을 볼 수 있고, AI 분석은 아직 준비 중이에요.</p>
    </div>
    <figure class="mock hero-mock">
      <figcaption>예시 화면</figcaption>
      ${sampleClip ? html`<video class="sample-clip" src="${asset(sampleClip.side.src)}" poster="${asset(sampleClip.side.poster)}" muted playsinline loop autoplay preload="metadata" aria-label="${sample.name} 시범 클립"></video>` : poseArt(sample.id)}
      <strong>${sample.name}</strong>
      <ul>${sample.checkpoints.map((c) => html`<li>${c.label}</li>`)}</ul>
    </figure>
    <dl class="numbers">
      <div><dt>종목</dt><dd>${catalog.sports.length}</dd></div>
      <div><dt>기술</dt><dd>${catalog.skills.length}</dd></div>
      <div><dt>시범 클립 (기술마다 1편)</dt><dd>${clipCount}개</dd></div>
    </dl>
  </section>

  <div class="band" aria-hidden="true"><div>${names}${names}</div></div>

  <section class="slide center">
    <h2>제대로 배우고 싶은데,<br>레슨장에 가기는 쉽지 않죠.</h2>
    <ol class="worries">${worries.map(([q, a]) => html`<li class="card"><strong>“${q}”</strong><span>${a}</span></li>`)}</ol>
  </section>

  <section class="block how">
    <h2>어떻게 연습하나요</h2>
    <ol class="how-list">${features.map(([tag, title, text], i) => html`
      <li class="card"><span class="how-icon">${icon(['play', 'camera', 'chart'][i])}</span>
        <div><strong>${i + 1}. ${tag} — ${title}</strong><p>${text}</p></div></li>`)}</ol>
  </section>

  <section class="block">
    <h2>폼업이 지키는 것</h2>
    <div class="promise">
      <div class="card yes"><h3>이렇게 해요</h3><ul>
        <li>기술을 확인할 동작으로 나눠 보여 드려요</li>
        <li>아직 안 되는 기능은 출시 예정이라고 알려요</li>
        <li>던지기처럼 조심할 기술에는 안전 안내를 붙여요</li>
      </ul></div>
      <div class="card no"><h3>이런 건 안 해요</h3><ul>
        <li>분석하지 않은 점수를 보여 주지 않아요</li>
        <li>동의 없이 영상을 서버에 올리지 않아요</li>
        <li>올린 영상을 ${catalog.video?.days ?? 90}일 넘게 보관하지 않아요</li>
      </ul></div>
    </div>
  </section>

  <section class="slide center">
    <h2>이런 종목들을 배울 수 있어요!</h2>
    <p>지금은 ${catalog.sports.length}개 종목, 기술 ${catalog.skills.length}가지예요. 종목은 하나씩 늘려 갈게요.</p>
    <div class="floating">${catalog.sports.map((s) => html`<a href="#/lessons">${s.name}</a>`)}</div>
  </section>

  <section class="block courses">
    <h2>종목별 기술</h2>
    <div class="course-cards">${catalog.sports.map((sport) => html`
      <div class="card ${sport.id}">
        <h3>${icon(sport.id)} ${sport.name}</h3>
        <ul>${catalog.skills.filter((s) => s.sport === sport.id).map((s) => html`
          <li><a href="#/skill/${s.id}"><strong>${s.name}</strong><span>${s.hook}</span></a></li>`)}</ul>
      </div>`)}
    </div>
  </section>

  <section class="block faq">
    <h2>자주 묻는 질문</h2>
    ${faq.map(([q, a]) => html`<details class="card"><summary>${q}</summary><p>${a}</p></details>`)}
  </section>

  <section class="slide center pricing">
    <h2>요금제</h2>
    <div class="price-cards">${Object.entries(catalog.plans).map(([id, p]) => html`
      <div class="card">
        <h3>${p.name}</h3>
        <strong class="amount">월 ${won(p.monthly)}</strong>
        <p>${PLAN_COPY[id].for}</p>
      </div>`)}
    </div>
    <p class="soon">강의 영상과 AI 분석은 출시 예정이에요.</p>
    <a class="button secondary compare" href="#/pricing">요금제 비교</a>
    <p>가입은 무료예요. 만 14세 이상이면 누구나 시작할 수 있어요.</p>
    <div class="actions"><a class="button" href="#/signup">회원가입</a><a class="button secondary" href="#/login">로그인</a></div>
  </section>
</div>`;
};

// 강의 영상이 하나라도 있는지. 없으면 시청 완료와 그에 따른 표시를 숨긴다.
export const hasVideo = (catalog) => catalog.skills.some((s) => s.lessons.some((l) => l.video));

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

// 가입할 때 적은 종목이 있으면 그 종목의 기술을 먼저 권한다.
const ownSkills = (catalog, dash) => {
  const mine = catalog.skills.filter((k) => !dash.level || k.sport === dash.level.sport);
  return { mine, start: mine.find((k) => k.ai) ?? mine[0] };
};

export function memberHome({ catalog, profile, dash, summary, levelTop = '', levelSide = '' }) {
  const days = new Set(dash.submissions.map((s) => s.day));
  const streak = streakOf(days);
  const byId = (id) => catalog.skills.find((s) => s.id === id);
  const mission = dash.assignments.find((a) => !a.submitted);
  const { mine, start } = ownSkills(catalog, dash);
  const own = (id) => mine.some((k) => k.id === id);
  const recent = [...dash.submissions].filter((x) => own(x.skillId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const learning = dash.progress.find((p) => own(p.skillId) && p.done.length && p.done.length < (byId(p.skillId)?.lessons.length ?? 0));

  // 오늘 할 일은 하나만: 클럽 과제 → 보던 강의 → 최근 연습한 기술 → 첫 기술
  let todo;
  if (mission) todo = { skill: byId(mission.skillId), label: '클럽 과제', href: `#/shoot/${mission.skillId}`, action: '연습하러 가기' };
  else if (learning) {
    const skill = byId(learning.skillId);
    const next = skill.lessons.find((l) => !learning.done.includes(l.no));
    todo = { skill, label: `이어서 하기: ${next.no}편 ${next.title}`, href: `#/skill/${skill.id}/${next.no}`, action: '이어서 보기', progress: learning.done.length };
  } else if (recent) todo = { skill: byId(recent.skillId), label: '다시 연습하기', href: `#/shoot/${recent.skillId}`, action: '연습하러 가기' };
  else todo = { skill: start, label: '첫 강의', href: `#/skill/${start.id}`, action: '보러 가기' };

  // 첫 연습 전에는 할 일 하나만 보여 준다.
  const started = dash.submissions.length > 0;
  const first = todo.skill.ai ? todo.skill : start;
  if (!started) return html`<div class="column">${levelTop}<h1>${profile.name}님, 첫 연습을 해 볼까요?</h1>
    <div class="card today">
      ${poseArt(first.id)}
      <h2>${first.name}</h2>
      <a class="button wide" href="#/shoot/${first.id}">첫 연습 하기</a>
      <a class="button secondary wide" href="#/skill/${first.id}">강의 먼저 보기</a>
    </div>${levelSide}</div>`;
  const sel = dash.level?.sport ?? catalog.sports[0].id;
  const weekCount = dash.submissions.filter((s) => s.day >= kstDay(6)).length;
  const doneLessons = dash.progress.reduce((n, p) => n + p.done.length, 0);

  return html`<h1>${profile.name}님, 오늘의 연습이에요</h1>
  <div class="home-layout">
    <div>
    ${levelTop}
    <div class="card today">
      ${poseArt(todo.skill.id)}
      <span class="label">${todo.label}</span>
      <h2>${todo.skill.name}</h2>
      ${todo.progress && html`<progress class="bar" value="${todo.progress}" max="${todo.skill.lessons.length}" aria-label="강의 진도"></progress>`}
      <a class="button wide" href="${todo.href}">${todo.action}</a>
    </div>
    <section class="week-summary" aria-label="이번 주 연습 요약">
      <h2>이번 주 연습 요약</h2>
      <div class="card">
        <dl class="tiles3">
          <div><dt>주간 연습</dt><dd>${weekCount}회</dd></div>
          <div><dt>완료 강의</dt><dd>${doneLessons}편</dd></div>
          <a href="#/team"><dt>함께한 팀</dt><dd class="team">보기</dd></a>
        </dl>
        <ol class="week-dots" aria-label="최근 7일 연습">${[6, 5, 4, 3, 2, 1, 0].map((ago) => html`
          <li class="${days.has(kstDay(ago)) && 'on'} ${!ago && 'today'}"><span>${'일월화수목금토'[new Date(kstDay(ago)).getUTCDay()]}</span><i aria-hidden="true">${days.has(kstDay(ago)) ? '✓' : ''}</i></li>`)}</ol>
        <p class="sub">${streak ? `${streak}일째 이어 가는 중이에요. ` : ''}일주일에 이틀까지 쉬어도 연속 기록은 끊기지 않아요.</p>
      </div>
    </section>
    ${skillExplorer(catalog, { progress: dash.progress, sel, title: '종목별 기본기 탐색' })}
    </div>
    <div>${levelSide}${summary}</div>
  </div>`;
}

// 여기부터는 설치한 앱에서만 쓰는 화면. 설명을 빼고 할 일 위주로 보여 준다.
const INTRO = [
  ['basketball.jump_shot', '동작을 하나씩 배워요', '기술마다 확인할 동작을 나눠 놓았어요. 강의 영상은 출시 예정이에요.'],
  ['soccer.inside_pass', '편한 곳에서 따라 해요', '휴대폰을 어디에 두고 어떻게 서는지 알려 드려요.'],
  ['baseball.overhand_throw', '횟수를 남겨요', '연습한 횟수와 어려웠던 점을 기록하고 주별로 봐요.'],
];
export const onboarding = () => html`<div class="column onboard">${INTRO.map(([id, title, text], i) => html`
  <section id="intro-${i}" ${i ? 'hidden' : ''}>
    ${poseArt(id)}
    <p class="sub">${i + 1} / ${INTRO.length}</p>
    <h1>${title}</h1>
    <p>${text}</p>
    ${i < INTRO.length - 1
      ? html`<button class="wide" data-action="intro" data-next="${i + 1}">다음</button>
        <button class="secondary wide" data-action="introDone" data-to="#/login">건너뛰기</button>`
      : html`<button class="wide" data-action="introDone" data-to="#/signup">회원가입</button>
        <button class="secondary wide" data-action="introDone" data-to="#/login">로그인</button>`}
  </section>`)}</div>`;

export function appHome({ catalog, profile, dash }) {
  const byId = (id) => catalog.skills.find((s) => s.id === id);
  const mission = dash.assignments.find((a) => !a.submitted);
  const { mine, start } = ownSkills(catalog, dash);
  const own = (id) => mine.some((k) => k.id === id);
  const recent = [...dash.submissions].filter((x) => own(x.skillId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const learning = dash.progress.find((p) => own(p.skillId) && p.done.length && p.done.length < (byId(p.skillId)?.lessons.length ?? 0));
  const candidate = byId(mission?.skillId ?? recent?.skillId ?? learning?.skillId ?? start.id);
  const skill = candidate.ai ? candidate : start;
  const watching = learning ? byId(learning.skillId) : skill;
  const next = watching.lessons.find((l) => !learning?.done.includes(l.no)) ?? watching.lessons[0];
  const count = (from, to) => dash.submissions.filter((s) => s.day >= kstDay(from) && s.day <= kstDay(to)).length;

  return html`<div class="column">
    <h1 class="sr">${profile.name}님</h1>
    ${levelCard({ catalog, profile, level: dash.level })}
    <a class="card today" href="#/shoot/${skill.id}">
      ${poseArt(skill.id)}
      <span class="label">${mission ? '클럽 과제' : '오늘의 10분 미션'}</span>
      <h2>${skill.name} <span aria-hidden="true">›</span></h2>
      <span class="sub">눌러서 연습 기록 남기기</span>
    </a>
    ${levelDetails({ catalog, level: dash.level })}
    <a class="card row recent" href="#/skill/${watching.id}/${next.no}"><span><strong>이어 볼 강의</strong><br><span class="sub">${watching.name} ${next.no}편. ${next.title}</span></span><span>›</span></a>
    <a class="card row recent" href="#/my"><span><strong>최근 7일 연습 ${count(6, 0)}번</strong><br><span class="sub">그 전 7일은 ${count(13, 7)}번</span></span><span>›</span></a>
  </div>`;
}

// 가입할 때 적는 본인 수준. 종목, 경험, 기간.
export const CAREER_NAMES = {
  none: '처음 배워요', hobby: '취미로 해 왔어요', elementary: '초등학교 선수 출신', middle: '중학교 선수 출신', high: '고등학교 선수 출신', college: '대학·실업·프로 선수 출신',
};
export const levelFields = (catalog, now = {}) => html`
  <label>배우고 싶은 종목<select name="sport" required>
    <option value="" ${now.sport ? '' : 'selected'} disabled>고르기</option>
    ${catalog.sports.map((x) => html`<option value="${x.id}" ${x.id === now.sport ? 'selected' : ''}>${x.name}</option>`)}</select></label>
  <label>운동 경험<select name="career" required>
    <option value="" ${now.career ? '' : 'selected'} disabled>고르기</option>
    ${Object.entries(CAREER_NAMES).map(([id, name]) => html`<option value="${id}" ${id === now.career ? 'selected' : ''}>${name}</option>`)}</select></label>
  <label>경험 기간 (년, 처음이면 0)<input name="years" type="number" min="0" max="50" step="1" inputmode="numeric" value="${now.years ?? 0}" required></label>
  <p class="sub">적은 경험으로 임시 등급을 정해요. 등급은 앞으로 AI 측정 점수로 확정되고, 활동 레벨은 연습과 강의로 올라요.</p>`;

export function levelCard({ catalog, profile, level }) {
  if (!level) {
    return html`<section class="card level-ask"><h2>내 수준을 알려 주세요</h2>
      <p class="sub">종목과 경험을 적으면 나에게 맞는 레벨로 시작해요.</p>
      <form data-form="level" data-id="${profile.id}">${levelFields(catalog, profile)}<button>레벨 시작하기</button></form></section>`;
  }
  const sport = catalog.sports.find((x) => x.id === level.sport).name;
  return html`<section class="card level" aria-label="내 등급과 레벨">
    <p class="sub">${sport} · ${CAREER_NAMES[level.career]}${level.career !== 'none' && ` ${level.years}년`}</p>
    <div class="lv-row"><span class="lv-name">${level.grade.name}</span>
      ${level.grade.veteran && html`<span class="lv vet">선출</span>`}
      ${level.grade.placing && html`<span class="lv placing">배치 중</span>`}</div>
    ${level.grade.placing && html`<p class="sub">적은 경험으로 정한 임시 등급이에요. AI 자세 측정이 열리면 측정 점수로 확정해요.</p>`}
    <div class="act-row"><span class="lv">Lv.${level.level}</span><span class="sub">활동 레벨 · 다음까지 ${level.toNext} XP</span></div>
    <progress value="${level.pct}" max="100" aria-label="다음 활동 레벨까지"></progress>
  </section>`;
}

// 기술별 연습량과 이번 주 XP. 자세 점수가 아니라 본 강의와 연습 횟수로 센다.
export function levelDetails({ catalog, level }) {
  if (!level) return '';
  const name = (id) => catalog.skills.find((k) => k.id === id)?.name ?? '';
  const weakest = [...level.skills].sort((a, b) => a.mastery - b.mastery)[0];
  const lines = [
    level.week.practices > 0 && ['연습 기록', `${level.week.practices}번`, level.week.practiceXp],
    level.week.lessons > 0 && ['강의 완료', `${level.week.lessons}편`, level.week.lessonXp],
    level.week.streakXp > 0 && ['7일 연속 연습', '보너스', level.week.streakXp],
  ].filter(Boolean);
  return html`<section class="card" aria-label="기술별 연습량"><h2>기술별 연습량</h2>
    ${level.skills.map((k) => html`<div class="meter"><div class="row"><span>${name(k.skillId)}</span><strong>${k.mastery}%</strong></div>
      <progress class="${k.mastery < 40 && 'fix'}" value="${k.mastery}" max="100" aria-label="${name(k.skillId)}"></progress></div>`)}
    <p class="sub">자세 점수나 등급이 아니라, 본 강의와 연습한 횟수로 계산한 양이에요. AI 자세 분석이 열리면 분석 결과도 반영해요.</p>
    ${weakest && weakest.mastery < 100 && html`<p>먼저 늘려 볼 기술: <strong>${name(weakest.skillId)}</strong> · <a href="#/skill/${weakest.skillId}">강의 보기</a></p>`}
  </section>
  <section class="card" aria-label="이번 주 받은 XP"><h2>이번 주 받은 XP</h2>
    ${lines.length ? html`<ul class="xp-list">${lines.map(([label, count, xp]) => html`<li><span>${label} ${count}</span><strong>+${xp} XP</strong></li>`)}</ul>`
      : html`<p class="sub">이번 주에는 아직 없어요. 연습을 기록하면 20 XP, 강의를 마치면 15 XP, 7일 연속 연습하면 50 XP를 더 받아요. 하루에 받는 XP는 120까지예요.</p>`}
  </section>`;
}

// 로그인·가입 화면 위쪽: 로고, 제목, 한 줄 설명
export const authHead = (title, text) => html`<div class="auth-head"><span class="mark" aria-hidden="true"></span><h1>${title}</h1><p class="sub">${text}</p></div>`;
