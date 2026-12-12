import { html, render, won, icon, poseArt, shootGuide, lessonStage, sportRows, landing, memberHome, skillExplorer, authHead, onboarding, appHome, levelFields, levelCard, levelDetails, hasVideo, PLAN_COPY, planFeatures } from './ui.js';
import { clipPlayer, initClip } from './clip.js';
import { recordsView, infoView, settingsView, homeSummary, weekMeter, setGoal, shareCard, clubCard, teamPage } from './records.js';

const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
const $account = document.getElementById('account');
const $message = document.getElementById('message');

let catalog;
let me;
let meAt = 0; // me 를 받은 시각. 0이면 다음 화면에서 다시 받는다.

const skillById = (id) => catalog.skills.find((s) => s.id === id);
const day = (iso) => new Date(iso).toLocaleDateString('ko-KR');
const videoPlayer = (submissionId) => html`<video controls playsinline preload="metadata" src="/api/submissions/${submissionId}/video"></video>`;

// 영상은 코치 리뷰를 신청한 기록에만 올린다.
function videoBlock(s) {
  if (!s.review) return '';
  if (s.video) {
    return html`${videoPlayer(s.id)}
      <p class="sub">${day(s.video.expiresAt)}에 자동 삭제돼요. <button data-action="deleteVideo" data-id="${s.id}">영상 삭제</button></p>`;
  }
  if (!catalog.video) return html`<p class="sub">영상 업로드는 이 환경에서 지원하지 않아요.</p>`;
  const mb = catalog.video.maxBytes / 1024 / 1024;
  return html`<form data-form="video" data-id="${s.id}">
    <label>코치에게 보여 줄 영상 (MP4·MOV·WEBM, ${mb}MB까지)<input name="video" type="file" accept="${catalog.video.types.join(',')}" required></label>
    <p class="sub">${catalog.video.converted
      ? `서버에서 앞 ${catalog.video.maxSeconds}초만 압축해 저장하며, 소리와 촬영 위치 정보는 지워요.`
      : '이 환경에서는 원본 그대로 저장해요. 촬영 위치가 담길 수 있어요.'}</p>
    <label class="check"><input type="checkbox" name="consent" required> 이 영상을 서버에 올려 담당 코치에게 보여 주고 ${catalog.video.days}일간 보관하는 데 동의합니다.</label>
    <button>영상 올리기</button>
  </form>`;
}

let timer;
function notify(text) {
  $message.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $message.textContent = ''; }, 4000);
}

async function api(path, body) {
  if (body !== undefined) meAt = 0; // 바꾸는 요청 뒤에는 내 정보를 다시 받는다.
  if (globalThis.formupApi) return globalThis.formupApi(path, body); // 서버 없는 데모
  const res = await fetch(`/api${path}`, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json();
  if (res.status === 401) meAt = 0;
  if (!res.ok) throw new Error(data.error);
  return data;
}

// 내 프로필. 예전에 둘 이상 만든 계정은 선택한 것을 쓴다.
function currentProfile() {
  const list = me.profiles ?? [];
  return list.find((p) => p.id === localStorage.getItem('profileId')) ?? list[0] ?? null;
}

// 설치해서 연 휴대폰 앱인지 확인한다. 주소에 ?app 을 붙이면 브라우저에서도 앱 화면을 볼 수 있다.
if (new URLSearchParams(location.search).has('app')) sessionStorage.setItem('app', '1');
const isApp = Boolean(globalThis.Capacitor) || sessionStorage.getItem('app') === '1'
  || (matchMedia('(display-mode: standalone)').matches && matchMedia('(max-width: 900px)').matches);
document.documentElement.classList.toggle('is-app', isApp);

// 설치 가능한 브라우저(Android·PC Chrome/Edge)에서만 설치 버튼을 보여 준다.
let installPrompt = null;

function drawNav() {
  const { user } = me;
  const here = location.hash.split('/')[1] ?? '';
  const profile = user?.role === 'member' ? currentProfile() : null;
  const link = (name, symbol, label, extra) => html`<a class="${extra}" href="#/${name}" ${here === name ? html`aria-current="page"` : ''}>${icon(symbol)}<span>${label}</span></a>`;
  const member = user?.role === 'member';
  document.documentElement.classList.toggle('auth-page', ['login', 'signup', 'forgot', 'reset', 'verify'].includes(here));
  // 앱: 아래 탭은 홈 · 강의 · 촬영 · 기록 · 팀. 로그인 전에는 소개와 요금제를 두지 않는다.
  $nav.innerHTML = render(isApp && (member || !user) ? html`
    ${link('', 'home', member ? '홈' : '시작')}
    ${link('lessons', 'play', '강의')}
    ${member && link('record', 'camera', '연습')}
    ${member && link('my', 'chart', '기록')}
    ${!user && link('login', 'user', '로그인')}
  ` : html`
    ${link('', 'home', '홈')}
    ${link('lessons', 'play', '강의')}
    ${member && link('record', 'camera', '연습')}
    ${member && link('my', 'chart', '기록')}
    ${user?.role === 'coach' && link('coach', 'pen', '리뷰 관리')}
    ${user?.role === 'club' && link('club', 'team', '클럽')}
    ${!member && link('pricing', 'card', '요금제')}
    ${user && !member && link('account', 'user', '계정')}
    ${!user && link('login', 'user', '로그인')}
  `);
  $account.innerHTML = render(html`
    ${installPrompt && html`<button data-action="install">앱 설치</button>`}
    ${profile && me.profiles.length > 1 && html`<select id="profile-select" aria-label="프로필 선택">
      ${me.profiles.map((p) => html`<option value="${p.id}" ${p.id === profile.id ? 'selected' : ''}>${p.name}</option>`)}
    </select>`}
    ${!user && html`<a class="button ${!here && 'home-signup'}" href="#/signup">무료로 시작</a>`}
    ${member && html`<a class="me" href="#/settings" aria-label="설정" ${here === 'settings' ? html`aria-current="page"` : ''}>${icon('gear')}</a>
      <a class="me" href="#/account" aria-label="내 정보" ${here === 'account' ? html`aria-current="page"` : ''}>${icon('user')}</a>`}
    ${user && html`<button class="link ${user.role === 'member' && 'member-logout'}" data-action="logout">로그아웃</button>`}
  `);
}

const passwordForm = html`
    <p class="sub">바꾸면 다른 기기에서는 로그아웃돼요.</p>
    <form data-form="password">
      <label>현재 비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
      <label>새 비밀번호 (8자 이상)<input name="newPassword" type="password" minlength="8" maxlength="100" autocomplete="new-password" required></label>
      <button>비밀번호 바꾸기</button>
    </form>`;

const profileForm = () => html`
      <form data-form="profile" class="card">
        <label>이름<input name="name" maxlength="20" required></label>
        <label>생년월일<input name="birthDate" type="date" required></label>
        ${levelFields(catalog)}
        <label class="check"><input type="checkbox" name="trainingDataConsent"> (선택) 분석 정확도 개선을 위한 학습 데이터 활용에 동의합니다.</label>
        <a class="button secondary small" href="#/privacy" target="_blank">개인정보처리방침 보기</a>
        <button>프로필 만들기</button>
      </form>`;

// 로그인·가입 화면 옆에 두는 소개. 지금 실제로 되는 것만 적는다.
const authIntro = () => html`<aside class="auth-intro">
  ${poseArt('baseball.overhand_throw')}
  <h2>내 연습 기록을 남겨요</h2>
  <ul><li>기술마다 확인할 동작과 촬영 방법 보기</li><li>연습 횟수를 기록하고 주별로 보기</li></ul>
</aside>`;

const views = {
  async home() {
    if (me.user?.role !== 'member') {
      if (!isApp || me.user) return landing(catalog);
      return localStorage.getItem('onboarded') ? views.login() : onboarding();
    }
    const profile = currentProfile();
    if (!profile) return html`<div class="column"><h1>내 정보부터 입력해 주세요</h1><a class="button wide" href="#/my">프로필 만들기</a></div>`;
    const dash = await api(`/profiles/${profile.id}/dashboard`);
    if (isApp) return appHome({ catalog, profile, dash });
    return memberHome({ catalog, profile, dash, plan: catalog.plans[me.user.plan], planId: me.user.plan, summary: homeSummary({ catalog, profile, dash }),
      levelTop: levelCard({ catalog, profile, level: dash.level }), levelSide: levelDetails({ catalog, level: dash.level }) });
  },

  lessons() {
    return html`<div class="column"><h1>전체 강의 목록</h1>
      <p class="sub">기술마다 1편은 시범 클립을 바로 볼 수 있어요.</p>
      ${skillExplorer(catalog, { title: '종목별 기본기', count: true })}</div>`;
  },

  record() {
    if (me.user?.role !== 'member') return views.login();
    return html`<div class="column"><h1>오늘 연습할 기술 고르기</h1>
      <p class="sub">기술을 고르면 촬영 안내와 연습 기록 화면으로 이동해요.</p>
      ${skillExplorer(catalog, { title: '연습할 기술', practice: true })}</div>`;
  },

  async report(id) {
    if (me.user?.role !== 'member') return views.login();
    const profile = currentProfile();
    const dash = profile && await api(`/profiles/${profile.id}/dashboard`);
    const s = dash?.submissions.find((x) => x.id === id);
    if (!s) return html`<p>연습 기록을 찾을 수 없어요. <a href="#/my">기록 목록</a></p>`;
    // 점수는 만들지 않는다. 내가 남긴 내용과 이번 주 진행, 다음에 볼 강의를 보여 준다.
    const skill = skillById(s.skillId);
    return html`
      <p><a href="#/my">‹ 기록 목록</a></p>
      <h1>${s.skillName}</h1>
      <p class="sub">${s.day} 연습 기록</p>
      <div class="split">
        <div>
          <div class="tiles2">
            <div class="card"><span class="sub">반복 횟수</span><strong>${s.reps}회</strong></div>
            <div class="card"><span class="sub">촬영 각도</span><strong>${skill.camera ? skill.camera.view : '-'}</strong></div>
          </div>
          <h2>내가 남긴 내용</h2>
          <section class="card">
            <p class="memo">${s.memo || '적지 않았어요'}</p>
            <p class="sub">점수 평가 없이 내 감각만 기록했어요</p>
            ${weekMeter(profile, dash)}
          </section>
          ${videoBlock(s)}
          ${s.review?.comment ? html`<p class="card"><strong>${s.review.coachName}</strong>: ${s.review.comment}</p>`
            : s.review && html`<p><span class="badge">코치 리뷰 대기 중 (${catalog.review.hours}시간 안)</span></p>`}
        </div>
        <div>
          <section class="card"><h2>다음 연습 때 확인해 보세요</h2>
            ${skill.checkpoints.map((c) => html`<a class="row recent" href="#/skill/${skill.id}/${c.lessonNo}"><strong>${c.label}</strong><span>강의 ${c.lessonNo}편 보기</span></a>`)}</section>
          <div class="actions">
            <a class="button" href="#/shoot/${s.skillId}">다시 연습하러 가기</a>
            <button class="secondary" data-action="shareCard" data-skill="${s.skillName}" data-sport="${catalog.sports.find((x) => x.id === s.skillId.split(".")[0])?.name ?? ""}" data-day="${s.day}" data-reps="${s.reps}">공유 카드 만들기</button>
            ${!s.review && html`<button class="secondary" data-action="review" data-id="${s.id}" data-sport="${catalog.sports.find((x) => x.id === s.skillId.split(".")[0])?.name ?? ""}">코치 리뷰 신청 ${won(catalog.review.price)}</button>`}
          </div>
          <p><button class="link" data-action="deleteRecord" data-id="${s.id}">이 기록 삭제</button></p>
        </div>
      </div>`;
  },

  async skill(id, lesson) {
    const skill = skillById(id);
    if (!skill) return html`<p>기술을 찾을 수 없어요.</p>`;
    const member = me.user?.role === 'member';
    const profile = member ? currentProfile() : null;
    const dash = profile && await api(`/profiles/${profile.id}/dashboard`);
    const done = dash?.progress.find((p) => p.skillId === id).done ?? [];
    const allLessons = me.user && catalog.plans[me.user.plan].allLessons;
    const canWatch = (l) => l.no === 1 || allLessons;
    // 주소에 편 번호가 없으면 아직 보지 않은 첫 강의를 보여 준다.
    const current = skill.lessons.find((l) => String(l.no) === lesson)
      ?? skill.lessons.find((l) => canWatch(l) && !done.includes(l.no))
      ?? skill.lessons[0];
    const points = (no) => skill.checkpoints.filter((c) => c.lessonNo === no);
    const showClip = Boolean(current.clip) && canWatch(current);
    pendingClip = showClip ? current.clip : null;
    const records = dash?.submissions.filter((s) => s.skillId === id) ?? [];

    return html`
      <p class="crumb">${catalog.sports.find((x) => x.id === skill.sport)?.name} · ${skill.hook}</p>
      <h1 class="skill-title">${skill.name} <span class="chip good">${done.length} / ${skill.lessons.length}편</span></h1>
      ${skill.notice && html`<p class="notice">${skill.notice}</p>`}
      <div class="lesson-layout">
        <section aria-label="강의 재생">
          ${showClip ? clipPlayer(current.clip) : lessonStage(skill, current)}
          <h2>${current.no}편. ${current.title}</h2>
          ${!me.user && canWatch(current) && html`<p class="sub">로그인하지 않아도 1편은 볼 수 있어요. <a href="#/signup">무료로 가입</a>하면 다 본 강의와 연습 기록이 남아요.</p>`}
          ${!canWatch(current) && html`<div class="notice"><p>이 편은 베이직 요금제부터 볼 수 있어요.</p>
            <p><a class="button" href="#/skill/${id}/1">무료 1편 먼저 보기</a> <a class="button secondary" href="#/pricing">요금제 보기</a></p></div>`}
          <div class="chips">${points(current.no).map((c) => html`<span class="chip">${c.label}</span>`)}</div>
          ${profile && (current.video || current.cards.length > 0 || showClip) && canWatch(current) && (done.includes(current.no) ? html`<p><span class="chip good">다 봤어요</span></p>`
            : html`<p><button class="secondary" data-action="complete" data-skill="${id}" data-lesson="${current.no}">다 봤어요</button></p>`)}
        </section>
        <section>
          <div class="tabs" role="tablist">
            <button role="tab" aria-selected="true" data-action="tab" data-tab="lessons">강의</button>
            <button role="tab" aria-selected="false" data-action="tab" data-tab="points">체크포인트</button>
            <button role="tab" aria-selected="false" data-action="tab" data-tab="records">내 기록</button>
          </div>
          <div data-panel="lessons">
          ${!allLessons && html`<p class="sub">1편은 무료예요. 2~6편은 ${me.user ? '' : '로그인한 뒤 '}베이직 요금제부터 볼 수 있어요.</p>`}
          <ol class="playlist">${skill.lessons.map((l) => {
            const body = html`<span class="no" aria-hidden="true">${l.no}</span><span class="info"><strong>${l.title}</strong>
              ${done.includes(l.no) && html`<span class="chip good">다 봤어요</span>`}${!canWatch(l) && html`<span class="chip">베이직부터</span>`}</span>`;
            return html`<li>${canWatch(l)
              ? html`<a href="#/skill/${id}/${l.no}" ${l.no === current.no && html`aria-current="true"`}>${body}</a>`
              : html`<button data-action="upsell" ${l.no === current.no && html`aria-current="true"`}>${body}</button>`}</li>`;
          })}</ol>
          </div>
          <ul class="card" data-panel="points" hidden>${skill.checkpoints.map((c) => html`<li>${c.label}
            <span class="sub">강의 ${c.lessonNo}편에서 배워요</span></li>`)}</ul>
          <div data-panel="records" hidden>${records.length ? records.map((s) => html`<a class="card link-card" href="#/report/${s.id}">
            <strong>${s.day}</strong><span class="sub">${s.reps}회, 기록 보기</span></a>`) : !skill.ai ? html`<p class="sub">이 기술은 아직 연습 기록을 남길 수 없어요.</p>`
            : html`<p>아직 기록이 없어요. 연습한 뒤 횟수를 남기면 여기에 쌓여요.</p>
              <a class="button secondary" href="#/${member ? `shoot/${id}` : 'login'}">${member ? '첫 기록 남기기' : '로그인하고 기록하기'}</a>`}</div>
        </section>
      </div>
      ${skill.ai ? (!isApp && html`<div class="sticky-cta"><a class="button" href="#/shoot/${id}">${icon('camera')} 이 기술 연습하러 가기</a></div>`)
        : html`<p class="sub">이 기술은 강의로 배워요. 연습 기록과 AI 분석은 아직 지원하지 않아요.</p>`}
      <dialog class="sheet" id="upsell" aria-label="요금제 안내">
        <h2>이 강의는 베이직부터 볼 수 있어요</h2>
        ${member ? html`<p class="sub">시험 운영 중이라 돈은 청구되지 않아요.</p>
            ${['basic', 'pro'].map((p) => html`<button class="wide" data-action="plan" data-plan="${p}" data-billing="monthly">${catalog.plans[p].name} 월 ${won(catalog.plans[p].monthly)}</button>`)}`
          : html`<p><a class="button wide" href="#/login">로그인하고 시작하기</a></p>`}
        <button class="secondary wide" data-action="closeSheet">닫기</button>
      </dialog>`;
  },

  async shoot(id) {
    const skill = skillById(id);
    if (!skill?.ai) return html`<p>연습 기록을 남길 수 없는 기술이에요. <a href="#/lessons">강의 목록</a></p>`;
    const profile = me.user?.role === 'member' ? currentProfile() : null;
    // 앱에서는 촬영 안내를 처음 한 번만 펼치고, 이후에는 ? 버튼으로 연다.
    const seen = isApp && localStorage.getItem('guideSeen');
    if (isApp) localStorage.setItem('guideSeen', '1');
    return html`
      <p><a href="#/skill/${id}">‹ ${skill.name} 강의</a></p>
      <h1>${seen ? skill.name : '이렇게 찍을 준비를 해요'}</h1>
      ${seen && html`<button class="secondary small" data-action="openDetail" data-target="guide" aria-haspopup="dialog">? 촬영 방법</button>
        <dialog id="guide" class="detail" aria-label="촬영 방법">${shootGuide(skill.camera)}<button class="wide" data-action="closeDetail" data-target="guide">닫기</button></dialog>`}
      <div class="split">
      <div>${!seen && shootGuide(skill.camera)}</div>
      <div>
      <p>연습을 마치면 횟수와 어려웠던 점을 남겨요.</p>
      ${profile ? html`<form data-form="practice" data-skill="${id}" class="card">
          <label>몇 번 연습했나요?<input name="reps" type="number" min="1" max="100" value="5" required></label>
          <label>어려웠던 점<textarea name="memo" maxlength="500" rows="3" placeholder="예: 디딤발이 공에서 자꾸 멀어졌어요"></textarea></label>
          <button>다 했어요</button>
        </form>`
        : html`<p><a class="button wide" href="#/${me.user ? 'my' : 'login'}">${me.user ? '내 정보 입력하기' : '로그인하고 기록하기'}</a></p>`}
      </div>
      </div>`;
  },

  async my(sport, period) {
    if (me.user?.role !== 'member') return views.login();
    const profile = currentProfile();
    if (!profile) return html`<div class="column"><h1>내 정보부터 입력해 주세요</h1>${profileForm()}</div>`;
    const dash = await api(`/profiles/${profile.id}/dashboard`);
    return recordsView({ catalog, profile, dash: { ...dash, plan: me.user.plan }, sport, period });
  },

  async team() {
    if (me.user?.role !== 'member') return views.login();
    const profile = currentProfile();
    if (!profile) return html`<div class="column"><h1>팀</h1><a class="button wide" href="#/my">프로필 만들기</a></div>`;
    const [dash, info] = await Promise.all([api(`/profiles/${profile.id}/dashboard`), api(`/profiles/${profile.id}/team`)]);
    return teamPage({ profile, dash, info });
  },

  // 단톡방에서 받은 초대 링크. 로그인하지 않았으면 로그인한 뒤 이 화면으로 돌아온다.
  async join(code = '') {
    if (me.user?.role !== 'member') {
      sessionStorage.setItem('joinCode', code);
      return html`<div class="column"><p class="notice">팀 초대를 받았어요. 로그인하거나 가입하면 바로 참여할 수 있어요.</p>
        <a class="button wide" href="#/login">로그인</a><a class="button secondary wide" href="#/signup">회원가입</a></div>`;
    }
    const profile = currentProfile();
    if (!profile) return html`<div class="column"><h1>내 정보부터 입력해 주세요</h1><a class="button wide" href="#/my">프로필 만들기</a></div>`;
    const { team } = await api('/teams/lookup', { code });
    return html`<div class="column"><h1>${team.name}</h1>
      <p class="sub">팀원 ${team.members}/${team.seats}명. 참여할까요?</p>
      <form data-form="join" data-back="#/team"><input type="hidden" name="code" value="${code.toUpperCase()}">
        <label class="check"><input type="checkbox" name="shareConsent"> ${CONSENT_TEXT}</label>
        <button>팀 참여하기</button></form></div>`;
  },

  pricing() {
    // 앱에서는 지금 요금제와 사용량만 보여 주고, 변경은 웹에서 한다.
    if (isApp) {
      const member = me.user?.role === 'member';
      return html`<div class="column"><h1>요금제</h1>
        ${member && html`<div class="plan-now"><span>현재 요금제</span><strong>${catalog.plans[me.user.plan].name}</strong></div>
          <div class="card"><p>AI 분석은 아직 제공하지 않아요.</p><p class="sub">제공을 시작하면 이 요금제는 한 달에 ${me.usage.limit}번 쓸 수 있어요.</p></div>`}
        <p class="notice">요금제는 웹에서 바꿀 수 있어요. 인터넷 브라우저에서 아래 주소를 열어 주세요.<br><a class="button wide" href="${location.origin}${location.pathname}" target="_blank" rel="noopener">웹 브라우저에서 열기</a></p>
      </div>`;
    }
    return html`
      <h1>무료로 시작하고 필요한 만큼만 열어요</h1>
      <p class="sub">기술마다 1편 시범 클립은 누구나 무료로 볼 수 있습니다.</p>
      <p class="notice">지금은 시험 운영 중이라 요금제를 골라도 돈이 청구되지 않아요. 2~6편 강의 영상과 AI 분석은 아직 제공하지 않아요.</p>
      <div class="plans">${Object.entries(catalog.plans).map(([id, p]) => html`
        <div class="card plan ${id === 'basic' && 'featured'}">
          <h2>${p.name} ${me.user?.role === 'member' && me.user.plan === id ? html`<span class="badge gray">이용 중</span>`
            : id === 'basic' ? html`<span class="badge">가장 많이 선택</span>` : id === 'pro' && html`<span class="badge blue">주간 요약</span>`}</h2>
          <p class="price">월 ${won(p.monthly)}</p>
          <p class="sub">${PLAN_COPY[id].for}${catalog.yearly[id] && ` · 연간 결제 ${won(catalog.yearly[id])} (한 달 ${won(Math.round(catalog.yearly[id] / 12))}꼴)`}</p>
          <ul class="checks">
            <li>${p.allLessons ? '기술마다 6편의' : '기술마다 1편의'} 제목과 확인할 동작</li>
            <li>기술마다 1편의 시범 클립 (측면·정면, 슬로우)</li>
            <li>연습 횟수와 메모 기록</li>
            ${p.report && html`<li>최근 7일 주간 요약</li>`}
          </ul>
          <p class="sub">출시 예정: ${p.allLessons ? '2~6편 강의 영상, ' : ''}AI 분석 월 ${p.analyses}회</p>
          ${!me.user && html`<a class="button" href="#/signup">${id === 'free' ? '무료로 시작하기' : `${p.name} 시작하기`}</a>`}
          ${me.user?.role === 'member' && (me.user.plan === id
            ? html`<button disabled>이용 중 (${me.user.billing === 'yearly' ? '연간' : '월간'})</button>`
            : html`<button class="${id === 'pro' && 'secondary'}" data-action="plan" data-plan="${id}" data-billing="monthly">${id === 'free' ? '무료로 바꾸기' : `${p.name} 월간으로`}</button>
              ${id !== 'free' && html`<button class="secondary" data-action="plan" data-plan="${id}" data-billing="yearly">${p.name} 연간으로</button>`}`)}
        </div>`)}
      </div>
      <h2>따로 신청하는 서비스</h2>
      <div class="grid">
        <section class="card"><h3>코치 직접 리뷰</h3><p class="price">건당 ${won(catalog.review.price)}</p>
          <p>연습 영상을 올리면 해당 종목 코치가 ${catalog.review.hours}시간 안에 의견을 남겨요. 연습 기록 화면에서 신청해요.</p></section>
        <section class="card"><h3>클럽 라이선스</h3><p class="price">팀당 월 ${won(catalog.club.monthly)}</p>
          <p>선수 ${catalog.club.seats}명까지. 클럽 코치가 과제를 내고 선수별 연습 횟수를 확인해요.</p></section>
      </div>`;
  },

  async account() {
    if (!me.user) return views.login();
    if (me.user.role !== 'member') return html`<div class="column"><h1>계정 관리</h1><div class="card">${me.user.name}<br><span class="sub">${me.user.email}</span></div><h2>비밀번호 변경</h2>${passwordForm}</div>`;
    const profile = currentProfile();
    const dash = profile && await api(`/profiles/${profile.id}/dashboard`);
    return infoView({ catalog, me, profile, dash, usage: me.usage, passwordForm, profileForm: profileForm() });
  },

  settings() {
    if (me.user?.role !== 'member') return views.account();
    return settingsView({ me, passwordForm });
  },

  privacy() {
    // 앱 메뉴 없이 문서만 읽는 화면
    return html`<div class="doc-bar"><a href="#/">‹ 폼업으로 돌아가기</a><span>폼업</span></div>
      <article class="document">
      <h1>개인정보처리방침</h1>
      <p class="notice">폼업은 시험 운영 중입니다. 정식 출시 전에 이 방침의 내용이 바뀔 수 있습니다.</p>
      ${globalThis.formupApi && html`<p class="notice">지금 보는 데모는 입력한 내용을 서버로 보내지 않고 이 브라우저에만 저장합니다. 브라우저의 사이트 데이터를 지우면 모두 삭제됩니다. 웹페이지를 제공하는 GitHub는 접속 기록을 수집할 수 있습니다.</p>`}

      <nav class="toc" aria-label="목차"><ol>
          <li><button class="link" data-action="jump" data-target="p1">수집하는 항목과 목적</button></li>
          <li><button class="link" data-action="jump" data-target="p2">이용 대상</button></li>
          <li><button class="link" data-action="jump" data-target="p3">다른 사람에게 보이는 정보</button></li>
          <li><button class="link" data-action="jump" data-target="p4">보관 기간과 삭제</button></li>
          <li><button class="link" data-action="jump" data-target="p5">동의 철회와 클럽 탈퇴</button></li>
          <li><button class="link" data-action="jump" data-target="p6">쿠키와 브라우저 저장소</button></li>
          <li><button class="link" data-action="jump" data-target="p7">운영자와 문의처</button></li>
      </ol></nav>

      <h2 id="p1">1. 수집하는 항목과 목적</h2>
      <div class="table-wrap"><table>
        <tr><th>항목</th><th>목적</th></tr>
        <tr><td>이름, 이메일, 비밀번호(암호화 저장)</td><td>가입과 로그인</td></tr>
        <tr><td>생년월일</td><td>이용 대상(만 14세 이상) 확인</td></tr>
        <tr><td>종목·운동 경험·경험 기간</td><td>나에게 맞는 시작 레벨 정하기</td></tr>
        <tr><td>학습 데이터 활용 동의 여부</td><td>동의 이력 관리</td></tr>
        <tr><td>가입·로그인 등을 시도한 이메일과 접속 IP(알아볼 수 없게 변환해 최대 1시간 보관)</td><td>비밀번호 추측과 계정 대량 생성 방지</td></tr>
        <tr><td>강의 진도, 연습 횟수와 메모, 코치 코멘트, 요금제, 클럽 소속</td><td>서비스 제공</td></tr>
      </table></div>
      <p>영상은 코치 리뷰를 신청하고 따로 동의해 올린 것만 서버(Google Cloud 서울 리전)에 저장합니다. 올린 영상은 압축한 사본만 저장하며, 이때 소리와 촬영 위치 같은 부가 정보는 지우고 원본은 보관하지 않습니다. 자세 데이터와 결제 정보는 수집하지 않습니다.</p>

      ${catalog.mail && html`<p>이메일 인증과 비밀번호 재설정 메일을 보내기 위해 이메일 주소를 메일 발송 업체(국외 사업자)에 전달합니다.</p>`}

      <h2 id="p2">2. 이용 대상</h2>
      <p>폼업은 만 14세 이상이 이용하는 서비스입니다. 만 14세 미만은 가입할 수 없습니다.</p>

      <h2 id="p3">3. 다른 사람에게 보이는 정보</h2>
      <ul>
        <li>코치 리뷰를 신청하면 담당 종목 코치에게 나이, 기술, 반복 횟수, 메모와 올린 영상이 보입니다. 클럽 코치에게는 영상이 보이지 않습니다.</li>
        <li>동의하고 클럽에 참여하면 클럽 코치에게 이름, 나이, 완료 강의 수, 연습 기록 수가 보입니다.</li>
        <li>동의하고 팀원이 만든 팀에 참여하면 같은 팀 사람에게 이름과 연습 횟수가 보입니다. 나이와 영상은 보이지 않습니다.</li>
      </ul>

      <h2 id="p4">4. 보관 기간과 삭제</h2>
      <ul>
        <li>영상: 올린 날부터 90일이 지나면 삭제합니다. 그 전에도 해당 연습 기록 화면에서 직접 삭제할 수 있습니다.</li>
        <li>연습 기록: 직접 삭제할 때까지 보관합니다. 해당 연습 기록 화면에서 삭제할 수 있으며, 딸린 코치 리뷰와 영상도 함께 지워집니다.</li>
        <li>계정, 프로필, 강의 진도: 직접 삭제할 때까지 보관합니다. <a href="#/settings">설정</a>에서 프로필이나 계정을 삭제하면 해당 정보가 바로 지워집니다.</li>
        <li>프로필만 삭제한 경우, 요금제 한도 확인을 위한 월간 사용 횟수는 계정에 남습니다.</li>
      </ul>

      <h2 id="p5">5. 동의 철회와 클럽 탈퇴</h2>
      <p><a href="#/settings">설정</a>에서 언제든 할 수 있습니다.</p>
      <ul>
        <li>학습 데이터 활용 동의(선택)는 철회해도 서비스를 그대로 이용할 수 있습니다.</li>
        <li>클럽을 탈퇴하면 클럽 코치에게 하던 정보 공유가 바로 중단됩니다.</li>
      </ul>

      <h2 id="p6">6. 쿠키와 브라우저 저장소</h2>
      <p>로그인 유지, 선택한 프로필과 주간 연습 목표를 기억하는 데에만 씁니다. 광고·분석용 추적 도구는 쓰지 않습니다.</p>

      <h2 id="p7">7. 운영자와 문의처</h2>
      <p>개인정보 문의: <a href="mailto:formup.support@gmail.com">formup.support@gmail.com</a></p>
      <p>시험 운영 중입니다. 정보 삭제와 동의 철회는 <a href="#/settings">설정</a>에서 직접 할 수 있습니다.</p>
      </article>`;
  },

  login() {
    return html`<div class="auth">
      ${globalThis.formupApi && html`<p class="notice">데모 코치·클럽 계정: coach.basketball@demo.kr, club@demo.kr (비밀번호 demo1234)</p>`}
      ${authHead('다시 연습하러 오셨네요', '로그인하고 내 연습 기록과 강의를 이어서 보세요.')}
      <form data-form="login" class="card">
        <label>이메일<input name="email" type="email" autocomplete="username" placeholder="name@example.com" required></label>
        <label>비밀번호<input name="password" type="password" autocomplete="current-password" placeholder="비밀번호 입력" required></label>
        <button>로그인</button>
        ${catalog.mail && html`<a href="#/forgot">비밀번호를 잊었나요?</a>`}
      </form>
      <p>처음이신가요? <a href="#/signup">회원가입</a></p>
    </div>`;
  },

  signup() {
    return html`<div class="auth-layout">${authIntro()}<div class="auth">
      ${authHead('폼업 무료 시작하기', '만 14세 이상이면 가입 후 15개 기술의 1편 시범을 바로 볼 수 있어요.')}
      <form data-form="signup" class="card">
        <label>이름<input name="name" maxlength="20" autocomplete="name" placeholder="김민준" required></label>
        <label>생년월일<input name="birthDate" type="date" autocomplete="bday" required></label>
        ${levelFields(catalog)}
        <label>이메일<input name="email" type="email" autocomplete="username" required></label>
        <label>비밀번호 (8자 이상)<input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="영문·숫자 조합 8자 이상" required></label>
        <label class="check"><input type="checkbox" required> <span>(필수) 이름, 이메일, 생년월일, 운동 경험 수집·이용에 동의합니다.</span></label>
        <a class="button secondary small" href="#/privacy" target="_blank">개인정보처리방침 보기</a>
        <button>가입하기</button>
      </form>
      <p>이미 계정이 있으신가요? <a href="#/login">로그인</a></p>
    </div></div>`;
  },

  forgot() {
    if (!catalog.mail) return html`<p>이 환경에서는 비밀번호를 재설정할 수 없어요.</p>`;
    return html`<div class="column"><h1>비밀번호 재설정</h1>
      <p class="sub">가입한 이메일을 입력하면 재설정 링크를 보내요.</p>
      <form data-form="forgot"><label>이메일<input name="email" type="email" required></label><button>재설정 메일 받기</button></form></div>`;
  },

  reset(token) {
    return html`<div class="column"><h1>새 비밀번호 정하기</h1>
      <form data-form="reset" data-token="${token}">
        <label>새 비밀번호 (8자 이상)<input name="newPassword" type="password" minlength="8" maxlength="100" autocomplete="new-password" required></label>
        <button>비밀번호 저장</button>
      </form></div>`;
  },

  verify(token) {
    return html`<div class="column"><h1>이메일 인증</h1>
      <p>본인이 가입한 것이 맞을 때만 눌러 주세요.</p>
      <button data-action="verifyEmail" data-token="${token}">이메일 인증하기</button></div>`;
  },

  async coach() {
    if (me.user?.role !== 'coach') return views.login();
    const { reviews } = await api('/coach/reviews');
    return html`
      <h1>코치 리뷰 관리</h1>
      ${reviews.length ? reviews.map((r) => html`<div class="card">
        <strong>${r.skillName}</strong> <span class="sub">만 ${r.age}세, ${r.reps}회, 기한 ${new Date(r.dueAt).toLocaleString('ko-KR')}</span>
        <p>${r.memo || '(메모 없음)'}</p>
        ${r.hasVideo ? videoPlayer(r.submissionId) : html`<p class="sub">올린 영상이 없어요.</p>`}
        ${r.comment ? html`<p><span class="chip good">답변 완료</span> ${r.comment} <span class="sub">정산 ${won(r.payout)}</span></p>`
          : html`<form data-form="answer" data-id="${r.id}"><textarea name="comment" rows="3" maxlength="1000" required aria-label="코멘트"></textarea><button>코멘트 보내기</button></form>`}
      </div>`) : html`<p class="sub">대기 중인 리뷰가 없어요.</p>`}`;
  },

  async club() {
    if (me.user?.role !== 'club') return views.login();
    const { teams } = await api('/club/teams');
    return html`
      <h1>클럽 대시보드</h1>
      <form data-form="team"><label>새 팀 이름<input name="name" maxlength="30" required></label><button>팀 만들기</button></form>
      ${teams.map((t) => html`<h2>${t.name} <span class="badge">초대 코드 ${t.code}</span></h2>
        <p class="sub">선수 ${t.players.length}/${catalog.club.seats}</p>
        ${t.players.length > 0 && html`<div class="next"><strong>이번 주에 연습 기록이 없는 선수</strong>
          <p>${t.players.filter((p) => !p.weekPractices).map((p) => p.name).join(', ') || '모두 연습했어요'}</p></div>`}
        <div class="table-wrap"><table><tr><th>선수</th><th>나이</th>${hasVideo(catalog) && html`<th>완료 강의</th>`}<th>연습 기록</th></tr>
          ${t.players.map((p) => html`<tr><td>${p.name}</td><td>${p.age}</td>${hasVideo(catalog) && html`<td>${p.lessons}</td>`}<td>${p.practices}</td></tr>`)}
        </table></div>
        <p>배정한 과제: ${t.assignments.map((a) => a.skillName).join(', ') || '없음'}</p>
        <form data-form="assign" data-id="${t.id}">
          <label>과제 기술<select name="skillId">${catalog.skills.filter((s) => s.ai).map((s) => html`<option value="${s.id}">${catalog.sports.find((x) => x.id === s.sport).name} · ${s.name}</option>`)}</select></label>
          <button>과제 배정</button>
        </form>`)}`;
  },
};

// 첫 접속용 틀(index.html)을 화면을 옮길 때에도 쓴다.
const skeleton = $app.innerHTML;
const failed = '<p>화면을 불러오지 못했어요. <button class="secondary" data-action="retry">다시 시도</button></p>';

let renderCount = 0;
let pendingClip = null;
let shown = '';
async function route() {
  const current = ++renderCount;
  const [, name = '', ...args] = location.hash.split('/');
  const view = Object.hasOwn(views, name) ? views[name] : views.home;
  document.body.classList.toggle('reading', name === 'privacy');
  // 다른 화면으로 옮길 때 오래 걸리면 틀을 보여 준다. 빨리 끝나면 깜빡이지 않게 그대로 둔다.
  const moving = shown !== location.hash && !(name === 'my' && shown.startsWith('#/my'));
  const waiting = moving && setTimeout(() => {
    if (current !== renderCount) return;
    $app.innerHTML = skeleton;
    window.scrollTo(0, 0);
  }, 150);
  try {
    // 다른 기기에서 바뀐 내용도 보이도록 1분이 지나면 다시 받는다.
    if (Date.now() - meAt > 60_000) {
      me = await api('/me');
      meAt = Date.now();
    }
    drawNav();
    const content = await view(...args);
    if (current !== renderCount) return;
    // 인증하지 않은 회원에게는 안내를 함께 보여 준다.
    const unverified = catalog.mail && me.user?.role === 'member' && !me.user.emailVerified
      && ['', 'my', 'report', 'account', 'team'].includes(name) && localStorage.getItem('verifyHidden') !== new Date().toDateString();
    $app.innerHTML = render([unverified && html`<div class="notice">이메일 인증 전에는 코치 리뷰 신청과 클럽 참여를 할 수 없어요. 받은 메일함을 확인해 주세요.
      <button class="secondary" data-action="sendVerification">인증 메일 다시 받기</button>
      <button class="link" data-action="hideVerify">오늘은 닫기</button></div>`, content]);
    // 시범 클립이 있는 강의는 플레이어를 연결한다.
    if (pendingClip) initClip(pendingClip);
    pendingClip = null;
    // 다른 화면으로 옮기면 맨 위(또는 다시 볼 강의)부터 보여 준다.
    const filtering = name === 'my' && shown.startsWith('#/my');
    if (shown !== location.hash && !filtering) {
      shown = location.hash;
      const wanted = document.getElementById('wanted');
      if (wanted) wanted.scrollIntoView();
      else window.scrollTo(0, 0);
    }
    shown = location.hash;
  } catch (err) {
    notify(err.message);
    // 틀만 남지 않게 다시 시도할 방법을 보여 준다.
    if (current === renderCount && $app.querySelector('.skeleton')) $app.innerHTML = failed;
  } finally {
    clearTimeout(waiting);
  }
}

const go = (hash) => {
  if (location.hash === hash) route();
  else location.hash = hash;
};

// 초대 링크를 먼저 열었다면 로그인한 뒤 그 팀 참여 화면으로 보낸다.
const CONSENT_TEXT = '같은 팀 사람에게 내 이름과 연습 횟수가 보이는 데 동의합니다.';
const takeJoin = () => {
  const code = sessionStorage.getItem('joinCode');
  sessionStorage.removeItem('joinCode');
  return code ? `#/join/${code}` : null;
};

const forms = {
  async login(data) {
    const { user } = await api('/login', data);
    go(takeJoin() ?? { coach: '#/coach', club: '#/club' }[user.role] ?? '#/');
  },
  async signup(data) {
    await api('/signup', { ...data, ageConfirmed: true });
    go(takeJoin() ?? '#/');
  },
  async password(data, form) {
    await api('/account/password', data);
    form.reset();
    notify('비밀번호를 바꿨어요.');
  },
  async forgot(data, form) {
    await api('/password/forgot', data);
    form.reset();
    notify('가입한 주소라면 재설정 메일을 보냈어요. 메일함을 확인해 주세요.');
  },
  async reset(data, form) {
    await api('/password/reset', { ...data, token: form.dataset.token });
    notify('비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.');
    go('#/login');
  },
  async deleteAccount(data) {
    await api('/account/delete', { password: data.password });
    localStorage.removeItem('profileId');
    notify('계정을 삭제했어요.');
    go('#/');
  },
  async deleteProfile(data, form) {
    await api(`/profiles/${form.dataset.id}/delete`, { password: data.password });
    notify('프로필을 삭제했어요.');
    route();
  },
  async level(data, form) {
    await api(`/profiles/${form.dataset.id}/level`, data);
    route();
  },
  async profile(data) {
    const { profile } = await api('/profiles', {
      ...data,
      trainingDataConsent: data.trainingDataConsent === 'on',
    });
    localStorage.setItem('profileId', profile.id);
    route();
  },
  async practice(data, form) {
    const { submission } = await api('/submissions', { profileId: currentProfile().id, skillId: form.dataset.skill, reps: Number(data.reps), memo: data.memo });
    notify('연습을 기록했어요.');
    go(`#/report/${submission.id}`);
  },
  async join(data, form) {
    await api('/teams/join', { profileId: currentProfile().id, code: data.code, shareConsent: data.shareConsent === 'on' });
    if (form.dataset.back) go(form.dataset.back);
    else route();
  },
  async createTeam(data) {
    await api('/teams', { profileId: currentProfile().id, name: data.name, shareConsent: data.shareConsent === 'on' });
    notify('팀을 만들었어요. 초대 링크를 보내 보세요.');
    route();
  },
  async video(data, form) {
    const file = data.video;
    if (file.size > catalog.video.maxBytes) throw new Error(`영상은 ${catalog.video.maxBytes / 1024 / 1024}MB까지 올릴 수 있어요.`);
    notify('영상을 올리고 변환하는 중이에요. 1분 정도 걸릴 수 있어요.');
    const res = await fetch(`/api/submissions/${form.dataset.id}/video`, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'X-Video-Consent': data.consent === 'on' ? 'yes' : 'no' },
      body: file,
    });
    if (!res.ok) throw new Error((await res.json()).error);
    notify('영상을 올렸어요.');
    route();
  },
  async answer(data, form) {
    await api(`/coach/reviews/${form.dataset.id}`, data);
    route();
  },
  async team(data) {
    await api('/club/teams', data);
    route();
  },
  async assign(data, form) {
    await api('/club/assignments', { teamId: form.dataset.id, ...data });
    route();
  },
};

const actions = {
  retry() {
    return catalog ? route() : location.reload();
  },
  theme({ value }) {
    globalThis.formupTheme.set(value);
    return route();
  },
  goal({ id, value }) {
    setGoal(id, Number(value));
    return route();
  },
  switchProfile({ id }) {
    localStorage.setItem('profileId', id);
    return route();
  },
  jump({ target }) {
    document.getElementById(target).scrollIntoView({ behavior: 'smooth' });
    document.querySelector(`[data-target=${target}]`).disabled = false;
  },
  openDetail({ target }) {
    document.querySelector(`[data-action=openDetail][data-target=${target}]`).disabled = false;
    document.getElementById(target).showModal();
  },
  closeDetail({ target }) {
    document.querySelector(`[data-action=closeDetail][data-target=${target}]`).disabled = false;
    document.getElementById(target).close();
  },
  reviewOnly() {
    const button = document.querySelector('[data-action=reviewOnly]');
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    for (const row of document.querySelectorAll('tr[data-review=false]')) row.hidden = on;
    button.disabled = false;
  },
  cardMove({ dir }) {
    const track = document.querySelector('.cards-track');
    const last = track.children.length - 1;
    const to = Math.min(Math.max(Math.round(track.scrollLeft / track.clientWidth) + Number(dir), 0), last);
    track.scrollTo({ left: to * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    document.querySelector(`[data-action=cardMove][data-dir="${dir}"]`).disabled = false;
  },
  tab({ tab }) {
    for (const el of document.querySelectorAll('[data-tab]')) {
      el.setAttribute('aria-selected', String(el.dataset.tab === tab));
      el.disabled = false;
    }
    for (const el of document.querySelectorAll('[data-panel]')) el.hidden = el.dataset.panel !== tab;
  },
  hook({ hook, panel }) {
    for (const el of document.querySelectorAll(`[data-panel="${panel}"] .skill-row`)) el.hidden = Boolean(hook) && el.dataset.hook !== hook;
    for (const el of document.querySelectorAll(`[data-panel="${panel}"] .hook-chips button`)) {
      el.setAttribute('aria-pressed', String(el.dataset.hook === hook));
      el.disabled = false;
    }
  },
  upsell() {
    document.getElementById('upsell').showModal();
    for (const el of document.querySelectorAll('[data-action=upsell]')) el.disabled = false;
  },
  closeSheet() {
    document.getElementById('upsell').close();
    document.querySelector('[data-action=closeSheet]').disabled = false;
  },
  async verifyEmail({ token }) {
    await api('/email/verify', { token });
    notify('이메일을 인증했어요.');
    go('#/');
  },
  hideVerify() {
    localStorage.setItem('verifyHidden', new Date().toDateString());
    route();
  },

  async sendVerification() {
    await api('/email/send-verification', {});
    notify('인증 메일을 보냈어요.');
  },
  intro({ next }) {
    for (const el of document.querySelectorAll('.onboard > section')) {
      el.hidden = el.id !== `intro-${next}`;
      el.querySelector('button').disabled = false;
    }
  },
  introDone({ to }) {
    localStorage.setItem('onboarded', '1');
    go(to);
  },
  async shareCard(data) {
    const done = await shareCard(data);
    if (done) notify(done);
    document.querySelector('[data-action=shareCard]').disabled = false;
  },
  async deleteRecord({ id }) {
    if (!confirm('이 연습 기록을 삭제할까요? 신청한 코치 리뷰와 올린 영상도 함께 지워지며 되돌릴 수 없어요.')) return route();
    await api(`/submissions/${id}/delete`, {});
    notify('기록을 삭제했어요.');
    go('#/my');
  },
  async deleteVideo({ id }) {
    if (confirm('영상을 삭제할까요?')) {
      await api(`/submissions/${id}/video/delete`, {});
      notify('영상을 삭제했어요.');
    }
    route();
  },
  async consent({ id, value }) {
    await api(`/profiles/${id}/consent`, { trainingDataConsent: value === 'true' });
    notify(value === 'true' ? '동의했어요.' : '동의를 철회했어요.');
    route();
  },
  async shareTeam({ code, team }) {
    const url = `${location.origin}${location.pathname}#/join/${code}`;
    const text = `${team} 팀에 들어와서 같이 연습해요.`;
    try {
      if (navigator.share) await navigator.share({ title: '폼업 팀 초대', text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        notify('초대 링크를 복사했어요. 단톡방에 붙여 넣어 주세요.');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') notify('링크를 보내지 못했어요. 초대 코드를 직접 알려 주세요.');
    }
    document.querySelector('[data-action=shareTeam]').disabled = false;
  },
  async leaveTeam({ id, team }) {
    // 취소하면 버튼을 다시 쓸 수 있게 화면을 새로 그린다.
    if (confirm(`${team}에서 탈퇴할까요? 다시 참여하려면 초대 코드가 필요해요.`)) {
      await api(`/profiles/${id}/leave-team`, {});
      notify('팀에서 탈퇴했어요.');
    }
    route();
  },
  async install() {
    await installPrompt.prompt();
    installPrompt = null;
    drawNav();
  },
  async logout() {
    await api('/logout', {});
    localStorage.removeItem('profileId');
    go('#/');
  },
  async complete({ skill, lesson }) {
    await api('/progress', { profileId: currentProfile().id, skillId: skill, lessonNo: Number(lesson) });
    route();
  },
  async review({ id, sport }) {
    const ok = confirm(`코치 리뷰를 신청할까요?\n${won(catalog.review.price)} · ${sport} 코치 · ${catalog.review.hours}시간 안 답변\n시험 운영 중이라 실제 돈은 나가지 않아요.`);
    if (!ok) return route();
    await api('/reviews', { submissionId: id });
    route();
  },
  async plan({ plan, billing }) {
    await api('/subscription', { plan, billing });
    notify('요금제를 바꿨어요. 돈은 청구되지 않아요.');
    route();
  },
};

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    await forms[form.dataset.form](Object.fromEntries(new FormData(form)), form);
  } catch (err) {
    notify(err.message);
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('click', async (e) => {
  // 팝업 바깥의 어두운 곳을 누르면 닫는다.
  if (e.target.matches('dialog.detail')) return e.target.close();
  const el = e.target.closest('[data-action]');
  if (!el) return;
  el.disabled = true;
  try {
    await actions[el.dataset.action](el.dataset);
  } catch (err) {
    notify(err.message);
    el.disabled = false;
  }
});

// 카드를 넘기면 "2 / 5" 표시를 바꾼다.
document.addEventListener('scroll', (e) => {
  if (!e.target.matches?.('.cards-track')) return;
  const n = Math.round(e.target.scrollLeft / e.target.clientWidth) + 1;
  document.querySelector('.cards-count').textContent = `${n} / ${e.target.children.length}`;
}, true);

document.addEventListener('change', (e) => {
  if (e.target.id !== 'profile-select') return;
  localStorage.setItem('profileId', e.target.value);
  route();
});

window.addEventListener('hashchange', route);
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  if (me) drawNav();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
try {
  catalog = await api('/catalog');
  route();
} catch {
  $app.innerHTML = failed;
}
