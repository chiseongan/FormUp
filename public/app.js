import { html, render, won, icon, poseArt, shootGuide, sportRows, landing, memberHome } from './ui.js';

const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
const $account = document.getElementById('account');
const $message = document.getElementById('message');

let catalog;
let me;

const skillById = (id) => catalog.skills.find((s) => s.id === id);
const day = (iso) => new Date(iso).toLocaleDateString('ko-KR');
const videoPlayer = (submissionId) => html`<video controls playsinline preload="metadata" src="/api/submissions/${submissionId}/video"></video>`;

// 영상은 코치 리뷰를 신청한 기록에만 올린다.
function videoBlock(s) {
  if (!s.review) return '';
  if (s.video) {
    return html`${videoPlayer(s.id)}
      <p class="sub">${day(s.video.expiresAt)}에 자동 삭제됩니다. <button data-action="deleteVideo" data-id="${s.id}">영상 삭제</button></p>`;
  }
  if (!catalog.video) return html`<p class="sub">영상 업로드는 이 환경에서 지원하지 않습니다.</p>`;
  const mb = catalog.video.maxBytes / 1024 / 1024;
  return html`<form data-form="video" data-id="${s.id}">
    <label>코치에게 보여 줄 영상 (MP4·MOV·WEBM, ${mb}MB까지)<input name="video" type="file" accept="${catalog.video.types.join(',')}" required></label>
    <p class="sub">${catalog.video.converted
      ? `서버에서 앞 ${catalog.video.maxSeconds}초만 압축해 저장하며, 소리와 촬영 위치 정보는 지웁니다.`
      : '이 환경에서는 원본 그대로 저장합니다. 촬영 위치가 담길 수 있습니다.'}</p>
    <label class="check"><input type="checkbox" name="consent" required> 이 영상을 서버에 올려 담당 코치에게 보여 주고 ${catalog.video.days}일간 보관하는 데 동의합니다. (만 14세 미만은 법정대리인이 동의)</label>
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
  if (globalThis.formupApi) return globalThis.formupApi(path, body); // 서버 없는 데모
  const res = await fetch(`/api${path}`, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

// 선택한 자녀(학습자) 프로필
function currentProfile() {
  const list = me.profiles ?? [];
  return list.find((p) => p.id === localStorage.getItem('profileId')) ?? list[0] ?? null;
}

// 설치 가능한 브라우저(Android·PC Chrome/Edge)에서만 설치 버튼을 보여 준다.
let installPrompt = null;

function drawNav() {
  const { user } = me;
  const profile = user?.role === 'member' ? currentProfile() : null;
  const here = location.hash.split('/')[1] ?? '';
  const link = (name, symbol, label, extra) => html`<a class="${extra}" href="#/${name}" ${here === name ? html`aria-current="page"` : ''}>${icon(symbol)}<span>${label}</span></a>`;
  const member = user?.role === 'member';
  $nav.innerHTML = render(html`
    ${link('', 'home', '홈')}
    ${link('lessons', 'play', '강의')}
    ${member && link('record', 'camera', '연습', 'center')}
    ${member && link('my', 'chart', '기록')}
    ${member && link('account', 'user', '마이')}
    ${user?.role === 'coach' && link('coach', 'pen', '리뷰 관리')}
    ${user?.role === 'club' && link('club', 'team', '클럽')}
    ${!member && link('pricing', 'card', '요금제')}
    ${user && !member && link('account', 'user', '계정')}
    ${!user && link('login', 'user', '로그인')}
  `);
  $account.innerHTML = render(html`
    ${installPrompt && html`<button data-action="install">앱 설치</button>`}
    ${profile && html`<select id="profile-select" aria-label="학습자 선택">
      ${me.profiles.map((p) => html`<option value="${p.id}" ${p.id === profile.id ? 'selected' : ''}>${p.name}</option>`)}
    </select>`}
    ${!user && html`<a class="button" href="#/signup">무료로 시작</a>`}
    ${user && html`<button class="link" data-action="logout">${user.name} · 로그아웃</button>`}
  `);
}

const views = {
  async home() {
    if (me.user?.role !== 'member') return landing(catalog);
    const profile = currentProfile();
    if (!profile) return html`<div class="column"><h1>학습자 프로필부터 만들어요</h1><a class="button wide" href="#/my">프로필 만들기</a></div>`;
    const dash = await api(`/profiles/${profile.id}/dashboard`);
    return memberHome({ catalog, profile, dash });
  },

  lessons() {
    return html`<h1>종목별 기본기 ${catalog.skills.length}개</h1>${sportRows(catalog)}`;
  },

  record() {
    if (me.user?.role !== 'member') return views.login();
    return html`<h1>어떤 기술을 연습할까요?</h1>
      <p class="sub">지금은 연습 기록만 저장합니다. AI 분석을 지원할 예정인 기술입니다.</p>
      <div class="grid">${catalog.skills.filter((s) => s.ai).map((s) => html`
        <a class="card link-card pick ${s.sport}" href="#/shoot/${s.id}">${icon(s.sport)}<span class="sub">${catalog.sports.find((x) => x.id === s.sport).name}</span><strong>${s.name}</strong></a>`)}</div>`;
  },

  async report(id) {
    if (me.user?.role !== 'member') return views.login();
    const profile = currentProfile();
    const dash = profile && await api(`/profiles/${profile.id}/dashboard`);
    const s = dash?.submissions.find((x) => x.id === id);
    if (!s) return html`<p>연습 기록을 찾을 수 없습니다. <a href="#/my">기록 목록</a></p>`;
    // 점수가 없으므로 첫 체크포인트를 다음에 확인할 것으로 안내한다.
    const next = s.analysis.checkpoints[0];
    return html`<div class="column">
      <p><a href="#/my">‹ 기록 목록</a></p>
      <h1>분석 리포트</h1>
      <p class="sub">${s.skillName} · ${s.day} · ${s.reps}회</p>
      ${videoBlock(s)}
      <div class="card hero-card">
        <div class="row start"><div class="ring empty">–</div><div><strong>점수 분석 준비 중</strong><p class="sub">AI 채점이 도입되기 전에는 점수가 나오지 않습니다.</p></div></div>
        ${s.memo && html`<p>메모: ${s.memo}</p>`}
      </div>
      ${next && html`<div class="next"><strong>이번 주 목표 · ${next.label}</strong>
        <p>강의를 다시 보고, 이 한 가지만 신경 쓰며 연습해 보세요.</p>
        <a href="#/skill/${s.skillId}/${next.lessonNo}">강의 ${next.lessonNo}편 다시 보기</a></div>`}
      <details class="card"><summary>다른 체크포인트 보기</summary>
        <div class="tiles">${s.analysis.checkpoints.slice(1).map((c) => html`
          <a class="card link-card" href="#/skill/${s.skillId}/${c.lessonNo}"><strong>${c.label}</strong><span class="sub">${c.score ?? '분석 준비 중'}</span><span>강의 ${c.lessonNo}편</span></a>`)}</div>
      </details>
      <div class="actions">
        <button class="link" data-action="deleteRecord" data-id="${s.id}">이 기록 삭제</button>
        ${!s.review ? html`<button class="secondary" data-action="review" data-id="${s.id}" data-sport="${catalog.sports.find((x) => x.id === skillById(s.skillId).sport).name}">코치 리뷰 ${won(catalog.review.price)} (모의 결제)</button>`
          : s.review.comment ? html`<p class="card"><strong>${s.review.coachName}</strong>: ${s.review.comment}</p>`
          : html`<span class="badge">코치 리뷰 대기 중 (${catalog.review.hours}시간 안)</span>`}
        <a class="button" href="#/shoot/${s.skillId}">다시 연습하러 가기</a>
      </div>
    </div>`;
  },

  async skill(id, lesson) {
    const skill = skillById(id);
    if (!skill) return html`<p>기술을 찾을 수 없습니다.</p>`;
    const member = me.user?.role === 'member';
    const profile = member ? currentProfile() : null;
    const dash = profile && await api(`/profiles/${profile.id}/dashboard`);
    const done = dash?.progress.find((p) => p.skillId === id).done ?? [];
    const allLessons = me.user && catalog.plans[me.user.plan].allLessons;
    const canWatch = (l) => l.no === 1 || allLessons;
    // 주소에 편 번호가 없으면 아직 보지 않은 첫 강의를 보여 준다.
    const current = skill.lessons.find((l) => String(l.no) === lesson && canWatch(l))
      ?? skill.lessons.find((l) => canWatch(l) && !done.includes(l.no))
      ?? skill.lessons[0];
    const points = (no) => skill.checkpoints.filter((c) => c.lessonNo === no);
    const records = dash?.submissions.filter((s) => s.skillId === id) ?? [];

    return html`
      <h1>${skill.name}</h1>
      ${skill.notice && html`<p class="notice">${skill.notice}</p>`}
      <div class="lesson-layout">
        <section aria-label="강의 재생">
          <div class="player">${poseArt(skill.sport)}<span>강의 영상 준비 중</span></div>
          <h2>${current.no}편. ${current.title}</h2>
          <div class="chips">${points(current.no).map((c) => html`<span class="chip">${c.label}</span>`)}</div>
          ${profile && (done.includes(current.no) ? html`<p><span class="chip good">다 봤어요</span></p>`
            : html`<p><button class="secondary" data-action="complete" data-skill="${id}" data-lesson="${current.no}">다 봤어요</button></p>`)}
        </section>
        <section>
          <div class="tabs" role="tablist">
            <button role="tab" aria-selected="true" data-action="tab" data-tab="lessons">강의</button>
            <button role="tab" aria-selected="false" data-action="tab" data-tab="points">체크포인트</button>
            <button role="tab" aria-selected="false" data-action="tab" data-tab="records">내 기록</button>
          </div>
          <ol class="playlist" data-panel="lessons">${skill.lessons.map((l) => {
            const body = html`${poseArt(skill.sport)}<span class="info"><strong>${l.no}. ${l.title}</strong>
              <span class="sub">${points(l.no).map((c) => c.label).join(' · ')}</span>
              ${done.includes(l.no) && html`<span class="chip good">다 봤어요</span>`}${!canWatch(l) && html`<span class="chip">잠김</span>`}</span>`;
            return html`<li>${canWatch(l)
              ? html`<a href="#/skill/${id}/${l.no}" ${l.no === current.no && html`aria-current="true"`}>${body}</a>`
              : html`<button data-action="upsell">${body}</button>`}</li>`;
          })}</ol>
          <ul class="card" data-panel="points" hidden>${skill.checkpoints.map((c) => html`<li>${c.label}
            <span class="sub">${c.range ? `유소년 ${c.range.youth.join('~')}° · 성인 ${c.range.adult.join('~')}°` : '기준 범위: 코치 승인 전'} · 강의 ${c.lessonNo}편</span></li>`)}</ul>
          <div data-panel="records" hidden>${records.length ? records.map((s) => html`<a class="card link-card" href="#/report/${s.id}">
            <strong>${s.day}</strong><span class="sub">${s.reps}회 · 리포트 보기</span></a>`) : html`<p class="sub">이 기술의 연습 기록이 없어요.</p>`}</div>
        </section>
      </div>
      ${skill.ai ? html`<div class="sticky-cta"><a class="button" href="#/shoot/${id}">${icon('camera')} 이 기술 연습하러 가기</a></div>`
        : html`<p class="sub">이 기술은 볼 트래킹 도입 이후 AI 분석을 지원합니다.</p>`}
      <dialog class="sheet" id="upsell" aria-label="요금제 안내">
        <h2>이 강의는 베이직부터 볼 수 있어요</h2>
        ${member ? html`<p class="sub">시험 버전이라 실제 결제는 일어나지 않아요.</p>
            ${['basic', 'pro'].map((p) => html`<button class="wide" data-action="plan" data-plan="${p}" data-billing="monthly">${catalog.plans[p].name} · 월 ${won(catalog.plans[p].monthly)}</button>`)}`
          : html`<p><a class="button wide" href="#/login">로그인하고 시작하기</a></p>`}
        <button class="secondary wide" data-action="closeSheet">닫기</button>
      </dialog>`;
  },

  async shoot(id) {
    const skill = skillById(id);
    if (!skill?.ai) return html`<p>연습 기록을 남길 수 없는 기술입니다. <a href="#/lessons">강의 목록</a></p>`;
    const profile = me.user?.role === 'member' ? currentProfile() : null;
    return html`<div class="column">
      <p><a href="#/skill/${id}">‹ ${skill.name} 강의</a></p>
      <h1>이렇게 찍을 준비를 해요</h1>
      ${shootGuide(skill.camera)}
      <p class="notice">앱에서 바로 찍기와 AI 분석은 준비 중이에요. 지금은 연습한 횟수를 남겨요.</p>
      ${profile ? html`<form data-form="practice" data-skill="${id}" class="card">
          <label>몇 번 연습했나요?<input name="reps" type="number" min="1" max="100" value="5" required></label>
          <label>어려웠던 점<textarea name="memo" maxlength="500" rows="3"></textarea></label>
          <button>다 했어요</button>
          <p class="sub">하루 20건까지 남길 수 있어요.</p>
        </form>`
        : html`<p><a class="button wide" href="#/${me.user ? 'my' : 'login'}">${me.user ? '학습자 프로필 만들기' : '로그인하고 기록하기'}</a></p>`}
    </div>`;
  },

  async my() {
    if (me.user?.role !== 'member') return views.login();
    const profile = currentProfile();
    const limit = catalog.plans[me.user.plan].profiles;
    const profileForm = html`
      <form data-form="profile" class="card">
        <strong>학습자 프로필 만들기</strong>
        <label>이름<input name="name" maxlength="20" required></label>
        <label>생년월일<input name="birthDate" type="date" required></label>
        <label class="check"><input type="checkbox" name="guardianConsent"> (만 14세 미만 필수) 법정대리인으로서 개인정보 수집·이용에 동의합니다.</label>
        <label class="check"><input type="checkbox" name="trainingDataConsent"> (선택) 분석 정확도 개선을 위한 학습 데이터 활용에 동의합니다.</label>
        <p class="sub"><a href="#/privacy">개인정보처리방침</a></p>
        <button>프로필 만들기</button>
      </form>`;
    if (!profile) return html`<h1>내 학습</h1>${profileForm}`;

    const dash = await api(`/profiles/${profile.id}/dashboard`);
    const started = dash.progress.filter((p) => p.done.length);
    return html`
      <h1>${profile.name}의 학습</h1>
      <p class="sub">${catalog.plans[me.user.plan].name} 요금제 · AI 분석 준비 중</p>

      <h2>주간 리포트</h2>
      ${dash.weekly
        ? html`<div class="card">최근 7일 동안 강의 ${dash.weekly.lessons}편을 보고, ${dash.weekly.practices}번 연습하며 ${dash.weekly.reps}회 반복했어요. 점수 변화는 AI 분석 도입 후 알려 드립니다.</div>`
        : html`<p>주간 리포트는 <a href="#/pricing">프로 요금제</a>에서 제공합니다.</p>`}
      <div class="placeholder">성장 그래프와 영상 비교는 AI 분석 도입 후 제공됩니다.</div>

      <h2>진도</h2>
      ${started.length ? started.map((p) => {
        const skill = skillById(p.skillId);
        return html`<div class="card"><a href="#/skill/${skill.id}">${skill.name}</a> ${p.done.length}/${skill.lessons.length}
          <progress value="${p.done.length}" max="${skill.lessons.length}"></progress></div>`;
      }) : html`<p class="sub">아직 본 강의가 없습니다. <a href="#/">강의 고르기</a></p>`}

      <h2>클럽</h2>
      ${profile.team ? html`<p>소속: <strong>${profile.team}</strong></p>
        ${dash.assignments.map((a) => html`<div class="card">과제: <a href="#/skill/${a.skillId}">${a.skillName}</a> <span class="chip ${a.submitted && 'good'}">${a.submitted ? '제출함' : '미제출'}</span></div>`)}`
        : html`<form data-form="join">
          <label>초대 코드<input name="code" required maxlength="6"></label>
          <label class="check"><input type="checkbox" name="shareConsent"> 클럽 코치에게 이름·나이·진도를 공유하는 데 동의합니다.</label>
          <button>팀 참여</button></form>`}

      <h2>연습 기록</h2>
      ${dash.submissions.length ? dash.submissions.map((s) => html`<a class="card link-card" href="#/report/${s.id}">
        <strong>${s.skillName}</strong><span class="sub">${s.day} · ${s.reps}회</span>
        <span>${s.review?.comment ? '코치 코멘트 도착' : s.review ? '코치 리뷰 대기 중' : '리포트 보기'}</span>
      </a>`) : html`<p class="sub">연습 기록이 없습니다.</p>`}

      ${me.profiles.length < limit && html`<h2>프로필 추가</h2>${profileForm}`}`;
  },

  pricing() {
    const features = (p) => [
      p.allLessons ? '전 종목 강의 무제한' : '기술별 첫 강의 1편',
      `AI 분석 월 ${p.analyses}회 (준비 중)`,
      p.report && '성장 리포트',
      p.profiles > 1 && '형제 프로필 1개 추가',
    ].filter(Boolean);
    return html`
      <h1>요금제</h1>
      <p class="notice">시험 버전입니다. 요금제를 바꿔도 실제 결제는 일어나지 않습니다.</p>
      <div class="grid three">${Object.entries(catalog.plans).map(([id, p]) => html`
        <div class="card plan ${id === 'pro' && 'featured'}">
          <h2>${p.name} ${id === 'pro' && html`<span class="badge">추천</span>`}</h2>
          <p><strong>월 ${won(p.monthly)}</strong>${catalog.yearly[id] && html`<br><span class="sub">연 ${won(catalog.yearly[id])} (2개월 할인)</span>`}</p>
          <ul>${features(p).map((f) => html`<li>${f}</li>`)}</ul>
          ${me.user?.role === 'member' && (me.user.plan === id
            ? html`<button disabled>이용 중 (${me.user.billing === 'yearly' ? '연간' : '월간'})</button>`
            : html`<button data-action="plan" data-plan="${id}" data-billing="monthly">${id === 'free' ? '무료로 변경' : '월간 선택'}</button>
              ${id !== 'free' && html`<button data-action="plan" data-plan="${id}" data-billing="yearly">연간 선택</button>`}`)}
        </div>`)}
      </div>
      <p>코치 직접 리뷰: 건당 ${won(catalog.review.price)} · 클럽 라이선스: 팀당 월 ${won(catalog.club.monthly)} (선수 ${catalog.club.seats}명)</p>`;
  },

  account() {
    if (!me.user) return views.login();
    const password = html`
      <h2>비밀번호 변경</h2>
      <p class="sub">바꾸면 다른 기기에서는 로그아웃됩니다.</p>
      <form data-form="password">
        <label>현재 비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
        <label>새 비밀번호 (8자 이상)<input name="newPassword" type="password" minlength="8" maxlength="100" autocomplete="new-password" required></label>
        <button>비밀번호 바꾸기</button>
      </form>`;
    if (me.user.role !== 'member') return html`<h1>계정 관리</h1><div class="card">${me.user.name}<br><span class="sub">${me.user.email}</span></div>${password}`;
    return html`
      <h1>계정 관리</h1>
      <div class="card">${me.user.name}<br><span class="sub">${me.user.email} · ${catalog.plans[me.user.plan].name} 요금제</span></div>
      <p><a href="#/pricing">요금제 보기</a> · <a href="#/privacy">개인정보처리방침</a></p>
      <h2>학습자 프로필과 동의</h2>
      ${me.profiles.length ? me.profiles.map((p) => html`<div class="card">
        <strong>${p.name}</strong> <span class="sub">만 ${p.age}세</span>
        <p>학습 데이터 활용 (선택): <strong>${p.trainingDataConsent ? '동의함' : '동의 안 함'}</strong>
          <button data-action="consent" data-id="${p.id}" data-value="${!p.trainingDataConsent}">${p.trainingDataConsent ? '동의 철회' : '동의하기'}</button></p>
        <p>클럽: ${p.team ? html`<strong>${p.team}</strong> <button data-action="leaveTeam" data-id="${p.id}" data-team="${p.team}">클럽 탈퇴</button>` : '소속 없음'}</p>
        <details>
          <summary>${p.guardianConsentAt ? '법정대리인 동의 철회 및 프로필 삭제' : '프로필 삭제'}</summary>
          <p class="notice">이 프로필의 진도, 연습 기록, 코치 리뷰, 클럽 소속이 바로 삭제되며 되돌릴 수 없습니다.</p>
          <form data-form="deleteProfile" data-id="${p.id}">
            <label>비밀번호 확인<input name="password" type="password" autocomplete="current-password" required></label>
            <button class="danger">프로필 삭제</button>
          </form>
        </details>
      </div>`) : html`<p class="sub">만든 프로필이 없습니다.</p>`}

      ${password}

      <h2>계정 삭제</h2>
      <p class="notice">계정, 학습자 프로필, 진도, 연습 기록, 코치 리뷰, 클럽 소속 정보가 바로 삭제되며 되돌릴 수 없습니다.</p>
      <form data-form="deleteAccount">
        <label>비밀번호 확인<input name="password" type="password" autocomplete="current-password" required></label>
        <label class="check"><input type="checkbox" required> 삭제하면 복구할 수 없다는 것을 확인했습니다.</label>
        <button class="danger">계정 삭제</button>
      </form>`;
  },

  privacy() {
    return html`
      <h1>개인정보처리방침</h1>
      <p class="notice">시험 버전의 초안입니다. 법률 검토를 받지 않았으며, 정식 출시 전에 확정해야 합니다.</p>
      ${globalThis.formupApi && html`<p class="notice">지금 보는 데모는 입력한 내용을 서버로 보내지 않고 이 브라우저에만 저장합니다. 브라우저의 사이트 데이터를 지우면 모두 삭제됩니다. 웹페이지를 제공하는 GitHub는 접속 기록을 수집할 수 있습니다.</p>`}

      <h2>1. 수집하는 항목과 목적</h2>
      <div class="table-wrap"><table>
        <tr><th>항목</th><th>목적</th></tr>
        <tr><td>보호자 또는 성인 본인의 이름, 이메일, 비밀번호(암호화 저장)</td><td>가입과 로그인</td></tr>
        <tr><td>학습자 이름, 생년월일</td><td>학습자 구분, 연령별 기준 적용</td></tr>
        <tr><td>법정대리인 동의 시각, 학습 데이터 활용 동의 여부</td><td>동의 이력 관리</td></tr>
        <tr><td>가입·로그인 등을 시도한 이메일과 접속 IP(알아볼 수 없게 변환해 최대 1시간 보관)</td><td>비밀번호 추측과 계정 대량 생성 방지</td></tr>
        <tr><td>강의 진도, 연습 횟수와 메모, 코치 코멘트, 요금제, 클럽 소속</td><td>서비스 제공</td></tr>
      </table></div>
      <p>영상은 코치 리뷰를 신청하고 따로 동의해 올린 것만 서버(Google Cloud 서울 리전)에 저장합니다. 올린 영상은 압축한 사본만 저장하며, 이때 소리와 촬영 위치 같은 부가 정보는 지우고 원본은 보관하지 않습니다. 자세 데이터와 결제 정보는 수집하지 않습니다.</p>

      ${catalog.mail && html`<p>이메일 인증과 비밀번호 재설정 메일을 보내기 위해 이메일 주소를 메일 발송 업체(국외 사업자)에 전달합니다.</p>`}

      <h2>2. 만 14세 미만 아동</h2>
      <p>법정대리인이 가입해 동의해야 프로필을 만들 수 있습니다.</p>

      <h2>3. 다른 사람에게 보이는 정보</h2>
      <ul>
        <li>코치 리뷰를 신청하면 담당 종목 코치에게 나이, 기술, 반복 횟수, 메모와 올린 영상이 보입니다. 클럽 코치에게는 영상이 보이지 않습니다.</li>
        <li>동의하고 클럽에 참여하면 클럽 코치에게 학습자 이름, 나이, 완료 강의 수, 연습 기록 수가 보입니다.</li>
      </ul>

      <h2>4. 보관 기간과 삭제</h2>
      <p>영상은 올린 날부터 90일이 지나면 삭제합니다. 내 학습 화면에서 언제든 먼저 삭제할 수 있습니다.</p>
      <p>삭제할 때까지 보관합니다. <a href="#/account">계정 관리</a>에서 프로필이나 계정을 삭제하면 해당 정보가 바로 지워집니다. 프로필만 삭제한 경우, 요금제 한도 확인을 위한 월간 사용 횟수는 계정에 남습니다.</p>

      <h2>동의 철회와 클럽 탈퇴</h2>
      <p><a href="#/account">계정 관리</a>에서 언제든 할 수 있습니다.</p>
      <ul>
        <li>학습 데이터 활용 동의(선택)는 철회해도 서비스를 그대로 이용할 수 있습니다.</li>
        <li>클럽을 탈퇴하면 클럽 코치에게 하던 정보 공유가 바로 중단됩니다.</li>
        <li>만 14세 미만의 법정대리인 동의를 철회하면 해당 프로필이 삭제됩니다.</li>
      </ul>

      <h2>5. 쿠키와 브라우저 저장소</h2>
      <p>로그인 유지와 선택한 학습자를 기억하는 데에만 씁니다. 광고·분석용 추적 도구는 쓰지 않습니다.</p>

      <h2>6. 운영자와 문의처</h2>
      <p>사업자명: (미정)<br>개인정보 보호책임자: (미정)<br>연락처: (미정)<br>시행일: (미정)</p>`;
  },

  login() {
    return html`<div class="auth">
      ${globalThis.formupApi && html`<p class="notice">데모 코치·클럽 계정: coach.basketball@demo.kr, club@demo.kr (비밀번호 demo1234)</p>`}
      <form data-form="login" class="card">
        <h1>로그인</h1>
        <label>이메일<input name="email" type="email" autocomplete="username" required></label>
        <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
        <button>로그인</button>
        ${catalog.mail && html`<a href="#/forgot">비밀번호를 잊었나요?</a>`}
      </form>
      <p>처음이신가요? <a href="#/signup">회원가입</a></p>
    </div>`;
  },

  signup() {
    return html`<div class="auth">
      <form data-form="signup" class="card">
        <h1>회원가입</h1>
        <p class="sub">보호자 또는 성인 본인이 가입합니다.</p>
        <label>이름<input name="name" maxlength="30" autocomplete="name" required></label>
        <label>이메일<input name="email" type="email" autocomplete="username" required></label>
        <label>비밀번호 (8자 이상)<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label class="check"><input type="checkbox" name="adult" required> 만 19세 이상입니다.</label>
        <p class="sub"><a href="#/privacy">개인정보처리방침</a>을 확인해 주세요.</p>
        <button>가입하기</button>
      </form>
      <p>이미 계정이 있나요? <a href="#/login">로그인</a></p>
    </div>`;
  },

  forgot() {
    if (!catalog.mail) return html`<p>이 환경에서는 비밀번호를 재설정할 수 없습니다.</p>`;
    return html`<div class="column"><h1>비밀번호 재설정</h1>
      <p class="sub">가입한 이메일을 입력하면 재설정 링크를 보냅니다.</p>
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
        <strong>${r.skillName}</strong> <span class="sub">만 ${r.age}세 · ${r.reps}회 · 기한 ${new Date(r.dueAt).toLocaleString('ko-KR')}</span>
        <p>${r.memo || '(메모 없음)'}</p>
        ${r.hasVideo ? videoPlayer(r.submissionId) : html`<p class="sub">올린 영상이 없습니다.</p>`}
        ${r.comment ? html`<p><span class="chip good">답변 완료</span> ${r.comment} <span class="sub">정산 ${won(r.payout)}</span></p>`
          : html`<form data-form="answer" data-id="${r.id}"><textarea name="comment" rows="3" maxlength="1000" required aria-label="코멘트"></textarea><button>코멘트 보내기</button></form>`}
      </div>`) : html`<p class="sub">대기 중인 리뷰가 없습니다.</p>`}`;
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
        <div class="table-wrap"><table><tr><th>선수</th><th>나이</th><th>완료 강의</th><th>연습 기록</th></tr>
          ${t.players.map((p) => html`<tr><td>${p.name}</td><td>${p.age}</td><td>${p.lessons}</td><td>${p.practices}</td></tr>`)}
        </table></div>
        <p>배정한 과제: ${t.assignments.map((a) => a.skillName).join(', ') || '없음'}</p>
        <form data-form="assign" data-id="${t.id}">
          <label>과제 기술<select name="skillId">${catalog.skills.filter((s) => s.ai).map((s) => html`<option value="${s.id}">${catalog.sports.find((x) => x.id === s.sport).name} · ${s.name}</option>`)}</select></label>
          <button>과제 배정</button>
        </form>`)}`;
  },
};

let renderCount = 0;
let shown = '';
async function route() {
  const current = ++renderCount;
  const [, name = '', ...args] = location.hash.split('/');
  const view = Object.hasOwn(views, name) ? views[name] : views.home;
  try {
    me = await api('/me');
    drawNav();
    const content = await view(...args);
    if (current !== renderCount) return;
    // 인증하지 않은 회원에게는 안내를 함께 보여 준다.
    const unverified = catalog.mail && me.user?.role === 'member' && !me.user.emailVerified
      && ['', 'my', 'report', 'account'].includes(name);
    $app.innerHTML = render([unverified && html`<div class="notice">이메일 인증 전에는 코치 리뷰 신청과 클럽 참여를 할 수 없습니다. 받은 메일함을 확인해 주세요.
      <button class="secondary" data-action="sendVerification">인증 메일 다시 받기</button></div>`, content]);
    // 다른 화면으로 옮기면 맨 위(또는 다시 볼 강의)부터 보여 준다.
    if (shown !== location.hash) {
      shown = location.hash;
      const wanted = document.getElementById('wanted');
      if (wanted) wanted.scrollIntoView();
      else window.scrollTo(0, 0);
    }
  } catch (err) {
    notify(err.message);
  }
}

const go = (hash) => {
  if (location.hash === hash) route();
  else location.hash = hash;
};

const forms = {
  async login(data) {
    const { user } = await api('/login', data);
    go({ coach: '#/coach', club: '#/club' }[user.role] ?? '#/');
  },
  async signup(data) {
    await api('/signup', { ...data, adult: data.adult === 'on' });
    go('#/my');
  },
  async password(data, form) {
    await api('/account/password', data);
    form.reset();
    notify('비밀번호를 바꿨습니다.');
  },
  async forgot(data, form) {
    await api('/password/forgot', data);
    form.reset();
    notify('가입한 주소라면 재설정 메일을 보냈습니다. 메일함을 확인해 주세요.');
  },
  async reset(data, form) {
    await api('/password/reset', { ...data, token: form.dataset.token });
    notify('비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.');
    go('#/login');
  },
  async deleteAccount(data) {
    await api('/account/delete', { password: data.password });
    localStorage.removeItem('profileId');
    notify('계정을 삭제했습니다.');
    go('#/');
  },
  async deleteProfile(data, form) {
    await api(`/profiles/${form.dataset.id}/delete`, { password: data.password });
    notify('프로필을 삭제했습니다.');
    route();
  },
  async profile(data) {
    const { profile } = await api('/profiles', {
      ...data,
      guardianConsent: data.guardianConsent === 'on',
      trainingDataConsent: data.trainingDataConsent === 'on',
    });
    localStorage.setItem('profileId', profile.id);
    route();
  },
  async practice(data, form) {
    const { submission } = await api('/submissions', { profileId: currentProfile().id, skillId: form.dataset.skill, reps: Number(data.reps), memo: data.memo });
    notify('연습을 기록했습니다.');
    go(`#/report/${submission.id}`);
  },
  async join(data) {
    await api('/teams/join', { profileId: currentProfile().id, code: data.code, shareConsent: data.shareConsent === 'on' });
    route();
  },
  async video(data, form) {
    const file = data.video;
    if (file.size > catalog.video.maxBytes) throw new Error(`영상은 ${catalog.video.maxBytes / 1024 / 1024}MB까지 올릴 수 있습니다.`);
    notify('영상을 올리고 변환하는 중입니다. 1분 정도 걸릴 수 있습니다.');
    const res = await fetch(`/api/submissions/${form.dataset.id}/video`, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'X-Video-Consent': data.consent === 'on' ? 'yes' : 'no' },
      body: file,
    });
    if (!res.ok) throw new Error((await res.json()).error);
    notify('영상을 올렸습니다.');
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
  tab({ tab }) {
    for (const el of document.querySelectorAll('[data-tab]')) {
      el.setAttribute('aria-selected', String(el.dataset.tab === tab));
      el.disabled = false;
    }
    for (const el of document.querySelectorAll('[data-panel]')) el.hidden = el.dataset.panel !== tab;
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
    notify('이메일을 인증했습니다.');
    go('#/');
  },
  async sendVerification() {
    await api('/email/send-verification', {});
    notify('인증 메일을 보냈습니다.');
  },
  async deleteRecord({ id }) {
    if (!confirm('이 연습 기록을 삭제할까요? 신청한 코치 리뷰와 올린 영상도 함께 지워지며 되돌릴 수 없습니다.')) return route();
    await api(`/submissions/${id}/delete`, {});
    notify('기록을 삭제했습니다.');
    go('#/my');
  },
  sample() {
    document.getElementById('sample').scrollIntoView({ behavior: 'smooth' });
    document.querySelector('[data-action=sample]').disabled = false;
  },
  async deleteVideo({ id }) {
    if (confirm('영상을 삭제할까요?')) {
      await api(`/submissions/${id}/video/delete`, {});
      notify('영상을 삭제했습니다.');
    }
    route();
  },
  async consent({ id, value }) {
    await api(`/profiles/${id}/consent`, { trainingDataConsent: value === 'true' });
    notify(value === 'true' ? '동의했습니다.' : '동의를 철회했습니다.');
    route();
  },
  async leaveTeam({ id, team }) {
    // 취소하면 버튼을 다시 쓸 수 있게 화면을 새로 그린다.
    if (confirm(`${team}에서 탈퇴할까요? 다시 참여하려면 초대 코드가 필요합니다.`)) {
      await api(`/profiles/${id}/leave-team`, {});
      notify('클럽에서 탈퇴했습니다.');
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
    const ok = confirm(`코치 리뷰를 신청할까요?\n${won(catalog.review.price)} · ${sport} 코치 · ${catalog.review.hours}시간 안 답변\n(모의 결제: 실제 돈은 나가지 않습니다)`);
    if (!ok) return route();
    await api('/reviews', { submissionId: id });
    route();
  },
  async plan({ plan, billing }) {
    await api('/subscription', { plan, billing });
    notify('요금제를 변경했습니다. (모의 결제)');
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
catalog = await api('/catalog');
route();
