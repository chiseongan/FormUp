// 기록·마이 화면(대시보드). 모든 숫자는 실제 연습 기록에서 계산한다. 점수는 AI 채점 전이라 만들지 않는다.
import { html, won, icon, poseArt, shootGuide, streakOf, kstDay, hasVideo, levelFields } from './ui.js';

const PERIODS = [['week', '이번 주', 7], ['month', '한 달', 30], ['quarter', '3개월', 90], ['all', '전체', Infinity]];
const WEEKDAYS = '일월화수목금토';

// 주간 목표는 이 기기에만 저장한다.
export const goalOf = (profileId) => Number(localStorage.getItem(`goal:${profileId}`)) || 3;
export const setGoal = (profileId, value) => localStorage.setItem(`goal:${profileId}`, Math.min(Math.max(value, 1), 14));

const weekday = (day) => new Date(day).getUTCDay();
// 이번 주(월요일부터) 연습 횟수
function thisWeek(submissions) {
  const monday = kstDay((weekday(kstDay()) + 6) % 7);
  return submissions.filter((s) => s.day >= monday).length;
}

export function badgesOf(catalog, profile, dash) {
  const subs = dash.submissions;
  const days = new Set(subs.map((s) => s.day));
  const reps = subs.reduce((n, s) => n + s.reps, 0);
  const lessons = dash.progress.reduce((n, p) => n + p.done.length, 0);
  const sports = new Set(subs.map((s) => s.skillId.split('.')[0]));
  return [
    ['첫 연습', 'camera', subs.length >= 1, '연습 기록 1번'],
    ['연습 10번', 'repeat', subs.length >= 10, '연습 기록 10번'],
    ['3일 이어 하기', 'chart', streakOf(days) >= 3, '이어서 3일 연습'],
    ['반복 100번', 'repeat', reps >= 100, '반복한 동작 100번'],
    ['첫 강의', 'play', lessons >= 1, '강의 1편 보기'],
    ['강의 10편', 'play', lessons >= 10, '강의 10편 보기'],
    ['3종목 체험', 'basketball', sports.size >= 3, '세 종목 모두 연습'],
    ['클럽 가입', 'team', Boolean(profile.team), '초대 코드로 참여'],
    ['과제 제출', 'shield', dash.assignments.some((a) => a.submitted), '클럽 과제 1번 제출'],
  ].filter(([, symbol, earned]) => symbol !== 'play' || earned || hasVideo(catalog))
    .map(([name, symbol, earned, how]) => ({ name, symbol, earned, how }));
}

export const badgeGrid = (badges) => html`<ul class="badges">${badges.map((b) => html`
  <li class="${b.earned && 'earned'}">${icon(b.symbol)}<strong>${b.name}</strong><span>${b.earned ? '받았어요' : b.how}</span></li>`)}</ul>`;

const meter = (label, value, max, text) => html`<div class="meter">
  <div class="row"><span>${label}</span><strong>${text ?? `${value} / ${max}`}</strong></div>
  <progress value="${Math.min(value, max)}" max="${max}" aria-label="${label}"></progress></div>`;

export const weekMeter = (profile, dash) => {
  const goal = goalOf(profile.id);
  const done = thisWeek(dash.submissions);
  return meter('이번 주 연습', done, goal, `${done} / ${goal}번`);
};

const goalCard = (profile, dash) => {
  const goal = goalOf(profile.id);
  const done = thisWeek(dash.submissions);
  return html`${weekMeter(profile, dash)}
    <p>${done >= goal ? '이번 주 목표를 채웠어요!' : `목표까지 ${goal - done}번 남았어요.`}</p>
    <div class="stepper"><span>주간 목표</span>
      <button class="secondary" data-action="goal" data-id="${profile.id}" data-value="${goal - 1}" aria-label="목표 줄이기">−</button>
      <strong>${goal}번</strong>
      <button class="secondary" data-action="goal" data-id="${profile.id}" data-value="${goal + 1}" aria-label="목표 늘리기">+</button></div>`;
};

// 최근 15주 달력. 열 하나가 월요일부터 일요일까지다.
function calendar(submissions) {
  const count = new Map();
  for (const s of submissions) count.set(s.day, (count.get(s.day) ?? 0) + 1);
  const today = (weekday(kstDay()) + 6) % 7;
  const cells = [];
  for (let week = 0; week < 15; week += 1) {
    for (let d = 0; d < 7; d += 1) {
      const ago = (14 - week) * 7 + today - d;
      if (ago < 0) continue;
      const day = kstDay(ago);
      const n = count.get(day) ?? 0;
      cells.push(html`<rect class="l${Math.min(n, 3)}" x="${week * 20}" y="${d * 20}" width="16" height="16" rx="4"><title>${day} · ${n}번</title></rect>`);
    }
  }
  const perWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const day of count.keys()) perWeekday[weekday(day)] += 1;
  const best = perWeekday.indexOf(Math.max(...perWeekday));
  const month = kstDay().slice(0, 7);
  return html`<svg class="calendar" viewBox="0 0 296 136" role="img" aria-label="최근 15주 연습 달력">${cells}</svg>
    <dl class="facts">
      <div><dt>연습한 날</dt><dd>${count.size}일</dd></div>
      <div><dt>이번 달</dt><dd>${[...count.keys()].filter((d) => d.startsWith(month)).length}일</dd></div>
      <div><dt>가장 많이 한 요일</dt><dd>${count.size ? `${WEEKDAYS[best]}요일` : '-'}</dd></div>
    </dl>`;
}

// 최근 8주 연습 횟수 막대
function weeklyBars(submissions) {
  const today = (weekday(kstDay()) + 6) % 7;
  const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map((back) => {
    const from = kstDay(today + back * 7);
    const to = kstDay(Math.max(today + back * 7 - 6, 0));
    return { from, n: submissions.filter((s) => s.day >= from && s.day <= to).length };
  });
  const max = Math.max(...weeks.map((w) => w.n), 1);
  return html`<svg class="bars" viewBox="0 0 400 150" role="img" aria-label="주별 연습 횟수">${weeks.map((w, i) => {
    const h = Math.round((w.n / max) * 100);
    return html`<rect x="${i * 50 + 10}" y="${120 - h}" width="30" height="${Math.max(h, 2)}" rx="6"/>
      <text x="${i * 50 + 25}" y="${112 - h}">${w.n || ''}</text><text class="axis" x="${i * 50 + 25}" y="142">${Number(w.from.slice(5, 7))}/${Number(w.from.slice(8))}</text>`;
  })}</svg>`;
}

const reviewState = (s) => (s.review.comment ? '코치 코멘트 도착' : '코치 리뷰 대기');

export function recordsView({ catalog, profile, dash, sport = 'all', period = 'all' }) {
  const skill = (id) => catalog.skills.find((s) => s.id === id);
  const sportName = (id) => catalog.sports.find((s) => s.id === id).name;
  const [, , length] = PERIODS.find(([id]) => id === period) ?? PERIODS[3];
  const bySport = dash.submissions.filter((s) => sport === 'all' || s.skillId.startsWith(`${sport}.`));
  const shown = length === Infinity ? bySport : bySport.filter((s) => s.day >= kstDay(length - 1));
  const comment = dash.submissions.find((s) => s.review?.comment);
  const badges = badgesOf(catalog, profile, dash);
  const learning = dash.progress.filter((p) => p.done.length && (sport === 'all' || p.skillId.startsWith(`${sport}.`)));
  const table = (rows) => html`<div class="table-wrap"><table class="log">
    <tr><th>연습</th><th>날짜</th><th>반복</th><th>메모</th></tr>
    ${rows.map((s) => html`<tr data-review="${String(Boolean(s.review))}">
      <td><a href="#/report/${s.id}">${s.skillName}</a> <span class="sub">${sportName(s.skillId.split('.')[0])}</span>
        ${s.review && html`<span class="chip ${s.review.comment && 'good'}">${reviewState(s)}</span>`}</td>
      <td>${s.day}</td><td>${s.reps}번</td><td class="memo">${s.memo || '-'}</td></tr>`)}
  </table></div>`;

  if (!dash.submissions.length) return html`<div class="column"><h1>${profile.name}님의 기록</h1>
    <section class="card"><p>연습 기록을 남기면 횟수와 달력이 여기에 나타나요.</p><a class="button" href="#/record">첫 연습 하기</a></section>
    ${dash.assignments.length > 0 && html`<section class="card"><h2>클럽 과제</h2>${dash.assignments.map((a) => html`<div class="row task"><span>${a.skillName}</span><a class="button" href="#/shoot/${a.skillId}">연습하기</a></div>`)}</section>`}</div>`;

  return html`
    <div class="dash-head">
      <div><p class="sub">${catalog.plans[dash.plan].name} 요금제</p><h1>${profile.name}님의 기록</h1></div>
      <div class="filters">
        <div class="chips" aria-label="종목">${[['all', '전체'], ...catalog.sports.map((s) => [s.id, s.name])].map(([id, name]) => html`
          <a class="pill" href="#/my/${id}/${period}" ${id === sport && html`aria-current="true"`}>${name}</a>`)}</div>
        <div class="chips segment" aria-label="기간">${PERIODS.map(([id, name]) => html`
          <a class="pill" href="#/my/${sport}/${id}" ${id === period && html`aria-current="true"`}>${name}</a>`)}</div>
      </div>
    </div>

    <dl class="stats three">
      <div class="card"><dt>연습 횟수</dt><dd>${shown.length}번</dd></div>
      <div class="card"><dt>반복한 동작</dt><dd>${shown.reduce((n, s) => n + s.reps, 0)}번</dd></div>
      <div class="card"><dt>이어 하는 중</dt><dd>${streakOf(new Set(dash.submissions.map((s) => s.day)))}일</dd></div>
    </dl>

    <div class="dash two-one">
      <section class="card"><h2>주별 연습 횟수</h2>${weeklyBars(bySport)}</section>
      <section class="card"><h2>이번 주 목표</h2>${goalCard(profile, dash)}
        ${comment && html`<div class="next"><strong>${comment.review.coachName}의 코멘트</strong>
          <p>${comment.review.comment}</p><a href="#/report/${comment.id}">기록에서 보기</a></div>`}</section>
    </div>

    <div class="dash even">
      <section class="card"><h2>연습 달력</h2>${calendar(bySport)}</section>
      <section class="card"><h2>주간 요약</h2>
        ${dash.weekly
          ? html`<p>최근 7일 동안 강의 ${dash.weekly.lessons}편을 보고, ${dash.weekly.practices}번 연습하며 ${dash.weekly.reps}번 반복했어요.</p>`
          : html`<p class="sub">주간 요약은 <a href="#/pricing">프로 요금제</a>에서 볼 수 있어요.</p>`}</section>
    </div>

    ${(learning.length > 0 || hasVideo(catalog)) && html`<section class="card"><div class="row"><h2>강의 진도</h2><a href="#/lessons">강의 목록</a></div>
      ${learning.length ? html`<div class="grid">${learning.map((p) => {
        const item = skill(p.skillId);
        const next = item.lessons.find((l) => !p.done.includes(l.no));
        return html`<div class="course">${poseArt(item.id)}<strong>${item.name}</strong>
          ${meter(sportName(item.sport), p.done.length, item.lessons.length, `${p.done.length}/${item.lessons.length}편`)}
          <p class="sub">${next ? `다음: ${next.no}편 ${next.title}` : '모두 봤어요'}</p>
          <a class="button secondary" href="#/skill/${item.id}">${next ? '이어 보기' : '다시 보기'}</a></div>`;
      })}</div>` : html`<p class="sub">아직 본 강의가 없어요. <a href="#/lessons">강의 고르기</a></p>`}</section>`}

    <div class="dash two-one">
      <section class="card"><div class="row"><h2>연습 기록 ${shown.length}개</h2>
          <button class="secondary" data-action="reviewOnly" aria-pressed="false">코치 리뷰만</button></div>
        ${shown.length ? html`${table(shown.slice(0, 10))}
          ${shown.length > 10 && html`<details><summary>${shown.length - 10}개 더 보기</summary>${table(shown.slice(10))}</details>`}`
          : html`<p class="sub">이 조건의 연습 기록이 없어요. <a href="#/record">연습하러 가기</a></p>`}</section>
      <div>
        ${profile.team && html`<section class="card"><h2>클럽 과제</h2><p class="sub">${profile.team}</p>
          ${dash.assignments.length ? dash.assignments.map((a) => html`<div class="row task"><span>${a.skillName}</span>
            ${a.submitted ? html`<span class="chip good">제출함</span>` : html`<a class="button" href="#/shoot/${a.skillId}">연습하기</a>`}</div>`)
            : html`<p class="sub">받은 과제가 없어요.</p>`}</section>`}
        <section class="card"><h2>배지 <span class="sub">${badges.filter((b) => b.earned).length} / ${badges.length}</span></h2>
          ${badgeGrid(badges)}</section>
      </div>
    </div>`;
}

const INFO_SECTIONS = [['profile', '프로필'], ['plan', '요금제'], ['club', '클럽']];
const SETTING_SECTIONS = [['theme', '화면 모드'], ['privacy', '개인정보·동의'], ['security', '계정 보안']];
const sideNav = (list, label) => html`<nav class="card side" aria-label="${label}">
      ${list.map(([id, name]) => html`<button data-action="jump" data-target="my-${id}">${name}</button>`)}</nav>`;

// 클럽 참여와 과제 제출 현황. 마이 화면과 앱의 팀 탭이 함께 쓴다.
export const clubCard = (profile, dash) => {
  const submitted = dash.assignments.filter((a) => a.submitted).length;
  return html`<section class="card" id="my-club"><h2>클럽</h2>
        ${profile.team ? html`<p><strong>${profile.team}</strong></p>
          ${dash.assignments.length > 0 && meter('과제 제출', submitted, dash.assignments.length)}
          <p class="sub">클럽 코치에게 이름, 나이, 완료 강의 수, 연습 기록 수가 보여요.</p>
          <button class="secondary" data-action="leaveTeam" data-id="${profile.id}" data-team="${profile.team}">클럽 탈퇴</button>`
          : html`<form data-form="join">
            <div class="inline"><label>초대 코드<input name="code" required maxlength="6"></label><button>팀 참여</button></div>
            <label class="check"><input type="checkbox" name="shareConsent"> 같은 팀 사람에게 내 이름과 연습 횟수가 보이는 데 동의합니다. (클럽 코치가 만든 팀이면 코치에게 나이와 완료 강의 수도 보여요.)</label></form>`}</section>`;
};

const CONSENT = '같은 팀 사람에게 내 이름과 연습 횟수가 보이는 데 동의합니다. (클럽 코치가 만든 팀이면 코치에게 나이와 완료 강의 수도 보여요.)';
// 팀 탭. 팀이 없으면 만들거나 참여하고, 있으면 초대와 팀원 연습 현황을 보여 준다.
export const teamPage = ({ profile, dash, info }) => {
  const t = info.team;
  const submitted = dash.assignments.filter((a) => a.submitted).length;
  if (!t) {
    return html`<div class="column"><h1>팀</h1>
      <section class="card"><h2>새 팀 만들기</h2>
        <p class="sub">동호회나 친구끼리 팀을 만들고 초대 링크를 단톡방에 보내세요. 서로 얼마나 연습했는지 볼 수 있어요.</p>
        <form data-form="createTeam"><label>팀 이름<input name="name" maxlength="30" required placeholder="예: 새벽 조기축구회"></label>
          <label class="check"><input type="checkbox" name="shareConsent"> ${CONSENT}</label>
          <button>팀 만들기</button></form></section>
      <section class="card"><h2>초대 코드로 참여</h2>
        <form data-form="join"><div class="inline"><label>초대 코드<input name="code" required maxlength="6"></label><button>팀 참여</button></div>
          <label class="check"><input type="checkbox" name="shareConsent"> ${CONSENT}</label></form></section></div>`;
  }
  return html`<div class="column"><h1>${t.name}</h1>
    <p class="sub">팀원 ${t.members}/${t.seats}명</p>
    ${t.code && html`<section class="card"><h2>팀원 초대</h2>
      <p class="sub">링크를 단톡방에 보내세요. 링크를 열고 로그인하면 바로 참여할 수 있어요.</p>
      <p>초대 코드 <span class="badge">${t.code}</span></p>
      <button class="wide" data-action="shareTeam" data-code="${t.code}" data-team="${t.name}">초대 링크 보내기</button></section>`}
    ${t.peerRun ? html`<section class="card"><h2>팀원 연습 현황</h2>
      <ul class="xp-list">${t.roster.map((m) => html`<li><span>${m.name}${m.me && ' (나)'}</span><strong>이번 주 ${m.weekPractices}번 · 전체 ${m.practices}번</strong></li>`)}</ul>
      <p class="sub">같은 팀 사람에게는 이름과 연습 횟수만 보여요.</p></section>`
      : html`<p class="sub">클럽 코치가 이름, 나이, 완료 강의 수, 연습 기록 수를 볼 수 있어요.</p>`}
    ${dash.assignments.length > 0 && html`<section class="card"><h2>클럽 과제</h2>${meter('과제 제출', submitted, dash.assignments.length)}
      ${dash.assignments.map((a) => html`<div class="row task"><span>${a.skillName}</span><a class="button" href="#/shoot/${a.skillId}">연습하기</a></div>`)}</section>`}
    <button class="secondary" data-action="leaveTeam" data-id="${profile.id}" data-team="${t.name}">팀 탈퇴</button></div>`;
};

export function infoView({ catalog, me, profile, dash, usage, passwordForm, profileForm }) {
  const plan = catalog.plans[me.user.plan];
  const canAdd = me.profiles.length < plan.profiles;
  const lessonTotal = catalog.skills.reduce((n, k) => n + k.lessons.length, 0);
  const sports = new Set(dash?.submissions.map((s) => s.skillId.split('.')[0]));

  return html`<div class="column account-page">
      <h1 class="sr">내 정보</h1>
      ${profile && html`<section class="card" id="my-profile">
        <div class="identity"><span class="avatar" aria-hidden="true">${[...profile.name][0]}</span>
          <div class="grow"><h2>${profile.name}</h2><p class="sub">${me.user.email}</p></div>
          ${dash?.level && html`<span class="level-pill">Lv.${dash.level.level}</span>`}</div>
        <p class="sub">만 ${profile.age}세${sports.size > 0 && `, ${catalog.sports.filter((s) => sports.has(s.id)).map((s) => s.name).join(', ')}`}${profile.team && `, ${profile.team}`}</p>
        <details><summary>내 수준 고치기</summary>
          <form data-form="level" data-id="${profile.id}">${levelFields(catalog, profile)}<button>저장</button></form></details>
      </section>`}

      <h2>내 사용량 및 요금제</h2>
      <section class="card" id="my-plan">
        <dl class="tiles3 two"><div><dt>누적 연습</dt><dd>${dash?.submissions.length ?? 0}회</dd></div>
          <div><dt>볼 수 있는 강의</dt><dd>${plan.allLessons ? lessonTotal : catalog.skills.length}/${lessonTotal}편</dd></div></dl>
        <div class="row plan-line"><span><strong>현재 플랜: ${plan.name} (월 ${won(plan.monthly)})${me.user.plan !== 'free' && ` · ${me.user.billing === 'yearly' ? '연간' : '월간'}`}</strong><br>
          <span class="sub">${plan.allLessons ? '기술별 6편 전체 이용 중' : '기술별 1편 시범 이용 중'}</span></span>
          <a class="button small" href="#/pricing">플랜 변경</a></div>
        <p class="sub">AI 분석은 아직 제공하지 않아요. 제공을 시작하면 이 요금제는 한 달에 ${usage.limit}번 쓸 수 있어요. 코치 직접 리뷰는 건당 ${won(catalog.review.price)}이에요.</p>
      </section>

      ${(!profile || me.profiles.length > 1 || canAdd) && html`<h2>${profile ? '프로필' : '내 정보 입력하기'}</h2><section class="card">
        <div class="grid">${me.profiles.map((p) => html`<button class="learner" data-action="switchProfile" data-id="${p.id}" aria-pressed="${String(p.id === profile?.id)}">
          <span><strong>${p.name}</strong><br><span class="sub">만 ${p.age}세${p.id === profile?.id && ', 사용 중'}</span></span></button>`)}</div>
        ${!profile ? profileForm : canAdd ? html`<details><summary>프로필 추가</summary>${profileForm}</details>`
          : html`<p class="sub">${plan.name} 요금제의 프로필 ${plan.profiles}개를 모두 쓰고 있어요.</p>`}
      </section>`}

      <h2>계정 관리</h2>
      <section class="card list-card">
        <details><summary>비밀번호 변경</summary>${passwordForm}</details>
        <a class="list-row" href="#/team"><span>소속 팀 관리${profile?.team && ` (${profile.team})`}</span><span aria-hidden="true">›</span></a>
        <a class="list-row" href="#/settings"><span>알림 및 앱 설정</span><span aria-hidden="true">›</span></a>
      </section>
      ${profile && clubCard(profile, dash)}
    </div>`;
}

export function settingsView({ me, passwordForm }) {
  return html`<div class="column account-page">
      <h1 class="sr">설정</h1>
      <h2>화면 모드</h2>
      <section class="card" id="my-theme">
        <div class="segment" role="group" aria-label="화면 모드">${[['light', '라이트'], ['dark', '다크'], ['auto', '기기 설정']].map(([id, name]) => html`
          <button class="pill" data-action="theme" data-value="${id}" ${globalThis.formupTheme.get() === id ? html`aria-current="true"` : ''}>${name}</button>`)}</div>
        <p class="sub">기기 설정은 휴대폰·컴퓨터의 라이트/다크 설정을 따라가요.</p></section>

      <h2>개인정보·동의</h2>
      <section class="card" id="my-privacy">
          ${me.profiles.map((p) => html`<div class="setting">
            <p><strong>${p.name}</strong>${p.guardianConsentAt && html` <span class="sub">법정대리인 동의 ${new Date(p.guardianConsentAt).toLocaleDateString('ko-KR')}</span>`}</p>
            <div class="row"><span>학습 데이터 활용 (선택): <strong>${p.trainingDataConsent ? '동의함' : '동의 안 함'}</strong></span>
              <button class="secondary small" data-action="consent" data-id="${p.id}" data-value="${!p.trainingDataConsent}">${p.trainingDataConsent ? '동의 철회' : '동의하기'}</button></div>
            <details><summary>${p.guardianConsentAt ? '법정대리인 동의 철회 및 프로필 삭제' : '프로필 삭제'}</summary>
              <p class="notice">이 프로필의 진도, 연습 기록, 코치 리뷰, 클럽 소속이 바로 삭제되며 되돌릴 수 없어요.</p>
              <form data-form="deleteProfile" data-id="${p.id}">
                <label>비밀번호 확인<input name="password" type="password" autocomplete="current-password" required></label>
                <button class="danger">프로필 삭제</button></form></details>
          </div>`)}</section>

      <h2>약관 및 정보</h2>
      <section class="card list-card">
        <a class="list-row" href="#/privacy"><span>개인정보 처리방침</span><span aria-hidden="true">›</span></a>
      </section>

      <h2>계정 보안</h2>
      <section class="card" id="my-security">
          <p>${me.user.name}<br><span class="sub">${me.user.email}</span></p>
          <details><summary>비밀번호 변경</summary>${passwordForm}</details>
          <details><summary>계정 삭제</summary>
            <p class="notice">계정, 프로필, 진도, 연습 기록, 코치 리뷰, 클럽 소속 정보가 바로 삭제되며 되돌릴 수 없어요.</p>
            <form data-form="deleteAccount">
              <label>비밀번호 확인<input name="password" type="password" autocomplete="current-password" required></label>
              <label class="check"><input type="checkbox" required> 삭제하면 복구할 수 없다는 것을 확인했습니다.</label>
              <button class="danger">계정 삭제</button></form></details></section>
      <button class="secondary wide logout" data-action="logout">로그아웃</button>
    </div>`;
}

// 홈 오른쪽에 보여 주는 기록 요약
export function homeSummary({ catalog, profile, dash }) {
  const recent = dash.submissions.slice(0, 3);
  const week = dash.submissions.filter((s) => s.day >= kstDay(6));
  const earned = badgesOf(catalog, profile, dash).filter((b) => b.earned);
  return html`
    <section class="card"><div class="row"><h2>최근 7일</h2><a href="#/my">전체 기록</a></div>
      <dl class="stats two">
        <div><dt>연습</dt><dd>${week.length}번</dd></div>
        <div><dt>반복</dt><dd>${week.reduce((n, s) => n + s.reps, 0)}번</dd></div>
      </dl>
      <p class="sub">주별 연습 횟수 (최근 8주)</p>${weeklyBars(dash.submissions)}</section>
    <section class="card"><h2>이번 주 목표</h2>${goalCard(profile, dash)}</section>
    <section class="card"><h2>최근 기록</h2>
      ${recent.length ? recent.map((s) => html`<a class="row recent" href="#/report/${s.id}">
        <span><strong>${s.skillName}</strong><br><span class="sub">${s.day}, ${s.reps}번</span></span>
        ${s.review && html`<span class="chip ${s.review.comment && 'good'}">${reviewState(s)}</span>`}</a>`)
        : html`<p class="sub">첫 연습을 남기면 여기에 쌓여요.</p>`}</section>
    <section class="card"><div class="row"><h2>배지 ${earned.length}개</h2><a href="#/my">전체 보기</a></div>
      ${earned.length ? badgeGrid(earned.slice(-4)) : html`<p class="sub">첫 연습을 하면 첫 배지를 받아요.</p>`}</section>`;
}

// 단톡방에 올리는 공유 카드. 이름과 메모는 넣지 않고, 점수도 만들지 않는다.
export async function shareCard({ skill, sport, day, reps }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const c = canvas.getContext('2d');
  const font = (weight, size) => `${weight} ${size}px "Pretendard Variable", sans-serif`;
  await document.fonts.load(font(900, 80), `폼업 연습 기록 ${skill}${sport}회0123456789`);
  const write = (text, y, weight, size, color) => {
    c.font = font(weight, size);
    c.fillStyle = color;
    c.fillText(text, 90, y, 900);
  };
  c.fillStyle = '#1F1A1A';
  c.fillRect(0, 0, 1080, 1080);
  c.fillStyle = '#7F1D2D';
  c.fillRect(90, 90, 120, 12);
  write('폼업', 200, 900, 64, '#fff');
  write(`${sport} 연습 기록`, 330, 700, 40, '#93B0F5');
  write(skill, 440, 900, 88, '#fff');
  write(`${reps}회`, 750, 900, 240, '#fff');
  write('연습했어요', 840, 700, 48, '#D3D9E8');
  write(day, 980, 500, 36, '#9FB0D6');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], `formup-${day}.png`, { type: 'image/png' });
  // 공유 창이 있는 기기에서는 바로 보내고, 없으면 파일로 저장한다.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return '';
    } catch (e) {
      if (e.name === 'AbortError') return '';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return '공유 카드 이미지를 저장했어요.';
}
