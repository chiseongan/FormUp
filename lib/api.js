import { SPORTS, SKILLS, PLANS, COACH_REVIEW, CLUB_LICENSE, findSkill, yearlyPrice } from './catalog.js';
import { analyze } from './analysis.js';
import { newId, hashPassword, checkPassword } from './store.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => { throw new ApiError(status, message); };

const text = (v, label, max = 100) => {
  if (typeof v !== 'string' || !v.trim()) fail(400, `${label}을(를) 입력해 주세요.`);
  if (v.length > max) fail(400, `${label}은(는) ${max}자까지 입력할 수 있습니다.`);
  return v.trim();
};

// 한국 시간 기준 날짜
const kstDay = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);

export function ageOf(birthDate, today = kstDay()) {
  const age = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? age - 1 : age;
}

const SESSION_MS = 7 * 24 * 3600e3;

export function createApi(store) {
  const db = store.data;

  const publicUser = (u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role,
    sport: u.sport ?? null, plan: u.plan, billing: u.billing,
  });

  const usage = (user) => {
    const month = kstDay().slice(0, 7);
    const used = db.submissions.filter((s) => s.userId === user.id && s.day.startsWith(month)).length;
    return { used: used + (user.removedUsage?.[month] ?? 0), limit: PLANS[user.plan].analyses };
  };

  const ownProfile = (user, id) =>
    db.profiles.find((p) => p.id === id && p.userId === user.id) ?? fail(404, '프로필을 찾을 수 없습니다.');

  const skillOr404 = (id) => findSkill(id) ?? fail(404, '기술을 찾을 수 없습니다.');

  const startSession = (user) => {
    const token = newId() + newId();
    db.sessions = db.sessions.filter((s) => s.expires > Date.now());
    db.sessions.push({ token, userId: user.id, expires: Date.now() + SESSION_MS });
    return token;
  };

  const doneLessons = (profileId, skillId) =>
    db.progress.filter((p) => p.profileId === profileId && p.skillId === skillId).map((p) => p.lessonNo);

  const submissionView = (s) => ({
    ...s,
    userId: undefined,
    skillName: findSkill(s.skillId).name,
    review: db.reviews.find((r) => r.submissionId === s.id) ?? null,
  });

  // [메서드, 경로, 필요한 역할(null=비로그인 허용), 처리 함수]
  const routes = [
    ['GET', '/api/catalog', null, () => ({
      sports: SPORTS, skills: SKILLS, plans: PLANS, review: COACH_REVIEW, club: CLUB_LICENSE,
      yearly: { basic: yearlyPrice('basic'), pro: yearlyPrice('pro') },
    })],

    ['POST', '/api/signup', null, ({ body, res }) => {
      const email = text(body.email, '이메일').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, '이메일 형식이 올바르지 않습니다.');
      if (email.endsWith('@demo.kr')) fail(400, '사용할 수 없는 이메일입니다.');
      const password = text(body.password, '비밀번호');
      if (password.length < 8) fail(400, '비밀번호는 8자 이상이어야 합니다.');
      const name = text(body.name, '이름', 30);
      if (db.users.some((u) => u.email === email)) fail(409, '이미 가입한 이메일입니다.');
      // 가입은 보호자 또는 성인 본인만 가능. 역할은 서버가 정한다.
      if (body.adult !== true) fail(400, '만 19세 이상(보호자 또는 성인 본인)만 가입할 수 있습니다.');
      const user = { id: newId(), email, name, role: 'member', password: hashPassword(password), plan: 'free', billing: 'monthly' };
      db.users.push(user);
      res.token = startSession(user);
      return { user: publicUser(user) };
    }],

    ['POST', '/api/login', null, ({ body, res }) => {
      const email = String(body.email ?? '').toLowerCase().trim();
      const user = db.users.find((u) => u.email === email);
      if (!user || !checkPassword(String(body.password ?? ''), user.password)) {
        fail(401, '이메일 또는 비밀번호가 맞지 않습니다.');
      }
      res.token = startSession(user);
      return { user: publicUser(user) };
    }],

    ['POST', '/api/logout', null, ({ token, res }) => {
      db.sessions = db.sessions.filter((s) => s.token !== token);
      res.token = '';
      return { ok: true };
    }],

    ['GET', '/api/me', null, ({ user }) => {
      if (!user) return { user: null };
      return {
        user: publicUser(user),
        usage: usage(user),
        profiles: db.profiles.filter((p) => p.userId === user.id).map((p) => ({
          ...p,
          age: ageOf(p.birthDate),
          team: db.teams.find((t) => t.id === p.teamId)?.name ?? null,
        })),
      };
    }],

    ['POST', '/api/profiles', 'member', ({ user, body }) => {
      const name = text(body.name, '프로필 이름', 20);
      const birthDate = text(body.birthDate, '생년월일', 10);
      const parsed = new Date(`${birthDate}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(parsed.getTime())
        || parsed.toISOString().slice(0, 10) !== birthDate || birthDate > kstDay()) {
        fail(400, '생년월일이 올바르지 않습니다.');
      }
      const limit = PLANS[user.plan].profiles;
      if (db.profiles.filter((p) => p.userId === user.id).length >= limit) {
        fail(403, `현재 요금제는 프로필 ${limit}개까지입니다.`);
      }
      const minor = ageOf(birthDate) < 14;
      if (minor && body.guardianConsent !== true) fail(400, '만 14세 미만은 법정대리인 동의가 필요합니다.');
      const profile = {
        id: newId(), userId: user.id, name, birthDate,
        guardianConsentAt: minor ? new Date().toISOString() : null,
        trainingDataConsent: body.trainingDataConsent === true, // 선택 동의
        teamId: null,
      };
      db.profiles.push(profile);
      return { profile };
    }],

    // 선택 동의는 언제든 켜고 끌 수 있다.
    ['POST', '/api/profiles/:id/consent', 'member', ({ user, params, body }) => {
      const profile = ownProfile(user, params.id);
      if (typeof body.trainingDataConsent !== 'boolean') fail(400, '동의 여부를 선택해 주세요.');
      profile.trainingDataConsent = body.trainingDataConsent;
      profile.trainingDataConsentChangedAt = new Date().toISOString();
      return { profile };
    }],

    // 클럽 탈퇴. 클럽 코치에게 하던 진도 공유가 바로 중단된다.
    ['POST', '/api/profiles/:id/leave-team', 'member', ({ user, params }) => {
      const profile = ownProfile(user, params.id);
      if (!profile.teamId) fail(400, '소속된 클럽이 없습니다.');
      profile.teamId = null;
      return { ok: true };
    }],

    // 프로필 삭제. 만 14세 미만의 법정대리인 동의 철회도 이 경로를 쓴다.
    ['POST', '/api/profiles/:id/delete', 'member', ({ user, params, body }) => {
      const profile = ownProfile(user, params.id);
      if (!checkPassword(String(body.password ?? ''), user.password)) fail(400, '비밀번호가 맞지 않습니다.');
      const removed = db.submissions.filter((s) => s.profileId === profile.id);
      const month = kstDay().slice(0, 7);
      const thisMonth = removed.filter((s) => s.day.startsWith(month)).length;
      user.removedUsage = { [month]: (user.removedUsage?.[month] ?? 0) + thisMonth };
      const ids = new Set(removed.map((s) => s.id));
      db.reviews = db.reviews.filter((r) => !ids.has(r.submissionId));
      db.submissions = db.submissions.filter((s) => s.profileId !== profile.id);
      db.progress = db.progress.filter((p) => p.profileId !== profile.id);
      db.profiles = db.profiles.filter((p) => p.id !== profile.id);
      return { ok: true };
    }],

    ['GET', '/api/profiles/:id/dashboard', 'member', ({ user, params }) => {
      const profile = ownProfile(user, params.id);
      const subs = db.submissions.filter((s) => s.profileId === profile.id);
      const weekAgo = kstDay(new Date(Date.now() - 6 * 24 * 3600e3));
      return {
        progress: SKILLS.map((s) => ({ skillId: s.id, done: doneLessons(profile.id, s.id) })),
        submissions: subs.map(submissionView).reverse(),
        assignments: db.assignments
          .filter((a) => a.teamId === profile.teamId)
          .map((a) => ({ ...a, skillName: findSkill(a.skillId).name, submitted: subs.some((s) => s.skillId === a.skillId && s.createdAt >= a.createdAt) })),
        weekly: PLANS[user.plan].report ? {
          lessons: db.progress.filter((p) => p.profileId === profile.id && p.day >= weekAgo).length,
          practices: subs.filter((s) => s.day >= weekAgo).length,
          reps: subs.filter((s) => s.day >= weekAgo).reduce((n, s) => n + s.reps, 0),
        } : null,
      };
    }],

    ['POST', '/api/progress', 'member', ({ user, body }) => {
      const profile = ownProfile(user, body.profileId);
      const skill = skillOr404(body.skillId);
      const lesson = skill.lessons.find((l) => l.no === body.lessonNo) ?? fail(404, '강의를 찾을 수 없습니다.');
      if (!PLANS[user.plan].allLessons && lesson.no !== 1) fail(403, '무료 요금제는 기술별 첫 강의만 볼 수 있습니다.');
      if (!doneLessons(profile.id, skill.id).includes(lesson.no)) {
        db.progress.push({ profileId: profile.id, skillId: skill.id, lessonNo: lesson.no, day: kstDay() });
      }
      return { done: doneLessons(profile.id, skill.id) };
    }],

    ['POST', '/api/submissions', 'member', ({ user, body }) => {
      const profile = ownProfile(user, body.profileId);
      const skill = skillOr404(body.skillId);
      if (!skill.ai) fail(400, '이 기술은 AI 분석 지원 대상이 아닙니다.');
      const reps = body.reps;
      if (!Number.isInteger(reps) || reps < 1 || reps > 100) fail(400, '반복 횟수는 1~100 사이로 입력해 주세요.');
      const memo = String(body.memo ?? '').slice(0, 500);
      const { used, limit } = usage(user);
      if (used >= limit) fail(403, `이번 달 AI 분석 ${limit}회를 모두 사용했습니다.`);
      const submission = {
        id: newId(), userId: user.id, profileId: profile.id, skillId: skill.id,
        reps, memo, day: kstDay(), createdAt: new Date().toISOString(),
        analysis: analyze(skill, { ageGroup: ageOf(profile.birthDate) < 16 ? 'youth' : 'adult' }),
      };
      db.submissions.push(submission);
      return { submission: submissionView(submission), usage: usage(user) };
    }],

    ['POST', '/api/reviews', 'member', ({ user, body }) => {
      const sub = db.submissions.find((s) => s.id === body.submissionId && s.userId === user.id)
        ?? fail(404, '연습 기록을 찾을 수 없습니다.');
      if (db.reviews.some((r) => r.submissionId === sub.id)) fail(409, '이미 리뷰를 신청했습니다.');
      const review = {
        id: newId(), submissionId: sub.id, price: COACH_REVIEW.price,
        requestedAt: new Date().toISOString(),
        dueAt: new Date(Date.now() + COACH_REVIEW.hours * 3600e3).toISOString(),
        comment: null, coachName: null, payout: null,
      };
      db.reviews.push(review);
      return { review };
    }],

    // 계정과 딸린 데이터를 모두 지운다. 실결제를 붙이면 법정 보관 대상 거래 기록은 따로 남겨야 한다.
    ['POST', '/api/account/delete', 'member', ({ user, body, res }) => {
      if (!checkPassword(String(body.password ?? ''), user.password)) fail(400, '비밀번호가 맞지 않습니다.');
      const profileIds = new Set(db.profiles.filter((p) => p.userId === user.id).map((p) => p.id));
      const submissionIds = new Set(db.submissions.filter((s) => s.userId === user.id).map((s) => s.id));
      db.reviews = db.reviews.filter((r) => !submissionIds.has(r.submissionId));
      db.submissions = db.submissions.filter((s) => s.userId !== user.id);
      db.progress = db.progress.filter((p) => !profileIds.has(p.profileId));
      db.profiles = db.profiles.filter((p) => p.userId !== user.id);
      db.sessions = db.sessions.filter((s) => s.userId !== user.id);
      db.users = db.users.filter((u) => u.id !== user.id);
      res.token = '';
      return { ok: true };
    }],

    // 결제는 모의 처리. 실제 PG 연동 전까지 과금이 일어나지 않는다.
    ['POST', '/api/subscription', 'member', ({ user, body }) => {
      if (!Object.hasOwn(PLANS, body.plan)) fail(400, '알 수 없는 요금제입니다.');
      user.plan = body.plan;
      user.billing = body.billing === 'yearly' ? 'yearly' : 'monthly';
      return { user: publicUser(user) };
    }],

    ['POST', '/api/teams/join', 'member', ({ user, body }) => {
      const profile = ownProfile(user, body.profileId);
      const code = String(body.code ?? '').trim().toUpperCase();
      const team = db.teams.find((t) => t.code === code) ?? fail(404, '초대 코드를 확인해 주세요.');
      if (body.shareConsent !== true) fail(400, '클럽 코치에게 진도를 공유하는 데 동의해야 합니다.');
      if (profile.teamId !== team.id && db.profiles.filter((p) => p.teamId === team.id).length >= CLUB_LICENSE.seats) {
        fail(403, '팀 정원이 가득 찼습니다.');
      }
      profile.teamId = team.id;
      return { team: team.name };
    }],

    ['GET', '/api/coach/reviews', 'coach', ({ user }) => ({
      reviews: db.reviews
        .map((r) => ({ r, s: db.submissions.find((s) => s.id === r.submissionId) }))
        .filter(({ s }) => findSkill(s.skillId).sport === user.sport)
        .map(({ r, s }) => ({
          ...r, skillName: findSkill(s.skillId).name, reps: s.reps, memo: s.memo,
          age: ageOf(db.profiles.find((p) => p.id === s.profileId).birthDate),
        }))
        .reverse(),
    })],

    ['POST', '/api/coach/reviews/:id', 'coach', ({ user, params, body }) => {
      const review = db.reviews.find((r) => r.id === params.id) ?? fail(404, '리뷰를 찾을 수 없습니다.');
      const sub = db.submissions.find((s) => s.id === review.submissionId);
      if (findSkill(sub.skillId).sport !== user.sport) fail(403, '담당 종목이 아닙니다.');
      if (review.comment) fail(409, '이미 답변한 리뷰입니다.');
      review.comment = text(body.comment, '코멘트', 1000);
      review.coachName = user.name;
      review.payout = Math.round(review.price * COACH_REVIEW.coachShare);
      return { review };
    }],

    ['GET', '/api/club/teams', 'club', ({ user }) => ({
      teams: db.teams.filter((t) => t.ownerId === user.id).map((t) => ({
        ...t,
        assignments: db.assignments.filter((a) => a.teamId === t.id).map((a) => ({ ...a, skillName: findSkill(a.skillId).name })),
        players: db.profiles.filter((p) => p.teamId === t.id).map((p) => ({
          name: p.name,
          age: ageOf(p.birthDate),
          lessons: db.progress.filter((x) => x.profileId === p.id).length,
          practices: db.submissions.filter((x) => x.profileId === p.id).length,
        })),
      })),
    })],

    ['POST', '/api/club/teams', 'club', ({ user, body }) => {
      const team = { id: newId(), ownerId: user.id, name: text(body.name, '팀 이름', 30), code: newId().slice(0, 6).toUpperCase() };
      db.teams.push(team);
      return { team };
    }],

    ['POST', '/api/club/assignments', 'club', ({ user, body }) => {
      const team = db.teams.find((t) => t.id === body.teamId && t.ownerId === user.id) ?? fail(404, '팀을 찾을 수 없습니다.');
      const skill = skillOr404(body.skillId);
      const assignment = { id: newId(), teamId: team.id, skillId: skill.id, createdAt: new Date().toISOString() };
      db.assignments.push(assignment);
      return { assignment };
    }],
  ].map(([method, path, role, handler]) => ({
    method, role, handler,
    pattern: new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
  }));

  return function handle(method, path, body, token) {
    const route = routes.find((r) => r.method === method && r.pattern.test(path)) ?? fail(404, '없는 경로입니다.');
    const session = db.sessions.find((s) => s.token === token && s.expires > Date.now());
    const user = session && db.users.find((u) => u.id === session.userId);
    if (route.role) {
      if (!user) fail(401, '로그인이 필요합니다.');
      if (user.role !== route.role) fail(403, '권한이 없습니다.');
    }
    const res = {};
    const data = route.handler({ user, body, token, res, params: path.match(route.pattern).groups ?? {} });
    if (method !== 'GET') store.save();
    return { data, token: res.token };
  };
}
