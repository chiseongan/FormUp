import { SPORTS, SKILLS, PLANS, COACH_REVIEW, CLUB_LICENSE, findSkill, yearlyPrice } from './catalog.js';
import { analyze } from './analysis.js';
import { newId, hashPassword, checkPassword } from './crypto.js';
import { kstDay } from './time.js';
import { CAREERS, levelOf } from './level.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => { throw new ApiError(status, message); };

const text = (v, label, max = 100) => {
  if (typeof v !== 'string' || !v.trim()) fail(400, `${label}을(를) 입력해 주세요.`);
  if (v.length > max) fail(400, `${label}은(는) ${max}자까지 입력할 수 있어요.`);
  if (v.includes('\0')) fail(400, `${label}에 사용할 수 없는 문자가 있어요.`);
  return v.trim();
};

export function ageOf(birthDate, today = kstDay()) {
  const age = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? age - 1 : age;
}

// 만 14세 이상 본인이 배우는 서비스다. 14세 미만은 법정대리인 동의가 필요해 받지 않는다.
const MIN_AGE = 14;
function allowedBirthDate(value) {
  const birthDate = text(value, '생년월일', 10);
  const parsed = new Date(`${birthDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(parsed.getTime())
    || parsed.toISOString().slice(0, 10) !== birthDate || birthDate > kstDay() || birthDate < '1900-01-01') {
    fail(400, '생년월일이 올바르지 않아요.');
  }
  if (ageOf(birthDate) < MIN_AGE) fail(400, `만 ${MIN_AGE}세 이상만 이용할 수 있어요.`);
  return birthDate;
}

// 가입할 때 적는 본인 수준. 안 보내면 레벨 없이 쓰고, 보내면 모두 올바라야 한다.
function selfLevel(body) {
  if (body.sport === undefined && body.career === undefined) return { sport: null, career: null, years: null };
  if (!SPORTS.some((x) => x.id === body.sport)) fail(400, '배우고 싶은 종목을 골라 주세요.');
  if (!CAREERS.includes(body.career)) fail(400, '운동 경험을 골라 주세요.');
  const years = body.career === 'none' ? 0 : Number(body.years ?? 0);
  if (!Number.isInteger(years) || years < 0 || years > 50) fail(400, '경험 기간은 0~50년 사이로 입력해 주세요.');
  return { sport: body.sport, career: body.career, years };
}

const SESSION_MS = 7 * 24 * 3600e3;

const MINUTE = 60e3;
export const DAILY_RECORDS = 20;
const MEMBER_TEAMS = 3;
const MAIL_PER_DAY = 200; // 서비스 전체. 발송 비용과 남용을 막는다.
const loginEmail = (body) => String(body.email ?? '').replaceAll('\0', '').toLowerCase().trim().slice(0, 100);

// 시도 제한. onSuccess: 성공했을 때 'clear'(초기화), 'release'(이번 시도만 빼기), 'keep'(그대로 센다)
const limit = (key, max, onSuccess, minutes = 15) => ({ key, max, onSuccess, windowMs: minutes * MINUTE });

function limitsFor(path, body, user, ip) {
  if (path === '/api/login') {
    const email = loginEmail(body);
    return [
      limit(`login:${email}:${ip}`, 5, 'clear'),
      limit(`login-ip:${ip}`, 30, 'release'),
      limit(`login-email:${email}`, 50, 'release'),
    ];
  }
  // 가입은 성공한 것도 세어 계정 대량 생성을 막는다.
  if (path === '/api/signup') return [limit(`signup-ip:${ip}`, 20, 'keep', 60)];
  // 가입 여부와 상관없이 똑같이 센다.
  if (path === '/api/password/forgot') {
    return [limit(`forgot-ip:${ip}`, 10, 'keep', 60), limit(`forgot:${loginEmail(body)}`, 3, 'keep', 60)];
  }
  if (path === '/api/password/reset') return [limit(`reset-ip:${ip}`, 20, 'release')];
  if (!user) return [];
  if (path === '/api/email/send-verification') return [limit(`verify-mail:${user.id}`, 3, 'keep', 60)];
  // 분석 횟수를 차감하지 않는 동안에도 기록이 무한히 쌓이지 않게 한다.
  if (path === '/api/submissions') return [limit(`records:${user.id}`, DAILY_RECORDS, 'keep', 24 * 60)];
  if (path === '/api/teams') return [limit(`team-new:${user.id}`, 5, 'keep', 24 * 60)];
  if (path === '/api/teams/join' || path === '/api/teams/lookup') {
    return [limit(`join:${user.id}`, 10, 'release'), limit(`join-ip:${ip}`, 30, 'release')];
  }
  // 로그인한 상태를 가로챈 사람이 비밀번호를 추측해 바꾸거나 데이터를 지우지 못하게 한다.
  if (path === '/api/account/delete' || path === '/api/account/password' || /^\/api\/profiles\/[^/]+\/delete$/.test(path)) {
    return [limit(`confirm:${user.id}`, 5, 'clear')];
  }
  return [];
}

// mail: { appUrl, send({ to, subject, text }) }. 없으면 인증·재설정 기능이 꺼진다.
export function createApi(store, { video = null, mail = null } = {}) {
  const publicUser = (u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role,
    sport: u.sport ?? null, plan: u.plan, billing: u.billing, emailVerified: Boolean(u.emailVerified),
  });

  const thisMonth = () => kstDay().slice(0, 7);
  const usage = async (repo, user) => ({ used: await repo.usage(user.id, thisMonth()), limit: PLANS[user.plan].analyses });

  const ownProfile = async (repo, user, id, options) => {
    const profile = await repo.profileById(id, options);
    return profile && profile.userId === user.id ? profile : fail(404, '프로필을 찾을 수 없어요.');
  };

  const skillOr404 = (id) => findSkill(id) ?? fail(404, '기술을 찾을 수 없어요.');
  const named = (row) => ({ ...row, skillName: findSkill(row.skillId)?.name ?? '종료된 기술' });
  // 예전에 낸, 기록을 남길 수 없는 기술의 과제는 보여 주지 않는다.
  const assignable = (rows) => rows.filter((a) => findSkill(a.skillId)?.ai);

  // 메일에는 사용자가 입력한 글(이름 등)을 넣지 않는다. 남의 주소로 보내는 광고에 악용될 수 있다.
  const MAILS = {
    verify: { minutes: 24 * 60, subject: '[폼업] 이메일 인증', guide: '아래 링크를 열고 "이메일 인증하기"를 눌러 주세요. 24시간 동안 쓸 수 있습니다.' },
    reset: { minutes: 30, subject: '[폼업] 비밀번호 재설정', guide: '아래 링크에서 새 비밀번호를 정해 주세요. 30분 동안 한 번만 쓸 수 있습니다.' },
  };
  // 보낼 메일을 res 에 담는다. 실제 발송은 DB 변경을 확정한 뒤에 한다.
  const queueMail = async (repo, res, user, kind) => {
    if (await repo.hitLimit('mail-all', 24 * 60 * MINUTE) > MAIL_PER_DAY) return false;
    const { minutes, subject, guide } = MAILS[kind];
    const token = newId() + newId();
    await repo.createEmailToken(user.id, kind, token, Date.now() + minutes * MINUTE);
    const link = `${mail.appUrl}/#/${kind}/${token}`;
    res.mail = { to: user.email, subject, text: `${guide}\n\n${link}\n\n본인이 요청하지 않았다면 링크를 누르지 말고 이 메일을 지워 주세요.` };
    return true;
  };
  const needMail = () => { if (!mail) fail(503, '메일 기능이 아직 준비되지 않았어요.'); };
  // 남에게 정보를 보여 주거나 비용이 드는 기능은 이메일을 확인한 계정만 쓴다.
  const needVerified = (user) => {
    if (mail && !user.emailVerified) fail(403, '이메일 인증이 필요해요. 계정 관리에서 인증 메일을 받을 수 있어요.');
  };

  const startSession = async (repo, user) => {
    const token = newId() + newId();
    await repo.createSession(token, user.id, Date.now() + SESSION_MS);
    return token;
  };

  const doneLessons = (progress, skillId) => progress.filter((p) => p.skillId === skillId).map((p) => p.lessonNo);

  // [메서드, 경로, 필요한 역할(null=비로그인 허용), 처리 함수]
  // 요청 하나가 트랜잭션 하나다. 중간에 실패하면 모두 되돌린다.
  const routes = [
    ['GET', '/api/catalog', null, () => ({
      sports: SPORTS, skills: SKILLS, plans: PLANS, review: COACH_REVIEW, club: CLUB_LICENSE,
      yearly: { basic: yearlyPrice('basic'), pro: yearlyPrice('pro') },
      video,
      mail: Boolean(mail),
    })],

    ['POST', '/api/signup', null, async ({ repo, body, res }) => {
      const email = text(body.email, '이메일').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, '이메일 형식이 올바르지 않아요.');
      if (email.endsWith('@demo.kr')) fail(400, '사용할 수 없는 이메일이에요.');
      const password = text(body.password, '비밀번호');
      if (password.length < 8) fail(400, '비밀번호는 8자 이상이어야 해요.');
      const name = text(body.name, '이름', 30);
      // 가입은 만 14세 이상 본인만 가능. 역할은 서버가 정한다.
      if (body.ageConfirmed !== true) fail(400, '만 14세 이상만 가입할 수 있어요.');
      const user = await repo.createUser({ email, name, role: 'member', password: hashPassword(password) })
        ?? fail(409, '이미 가입한 이메일이에요.');
      if (body.birthDate !== undefined) {
        await repo.createProfile({
          userId: user.id, name: name.slice(0, 20), birthDate: allowedBirthDate(body.birthDate),
          guardianConsentAt: null, trainingDataConsent: false, ...selfLevel(body),
        });
      }
      res.token = await startSession(repo, user);
      if (mail) await queueMail(repo, res, user, 'verify');
      return { user: publicUser(user) };
    }],

    ['POST', '/api/login', null, async ({ repo, body, res, ip }) => {
      const email = loginEmail(body);
      const user = await repo.userByEmail(email);
      if (!user || !checkPassword(String(body.password ?? ''), user.password)) {
        fail(401, '이메일 또는 비밀번호가 맞지 않아요.');
      }
      res.token = await startSession(repo, user);
      return { user: publicUser(user) };
    }],

    ['POST', '/api/logout', null, async ({ repo, token, res }) => {
      await repo.deleteSession(token);
      res.token = '';
      return { ok: true };
    }],

    ['GET', '/api/me', null, async ({ repo, user }) => {
      if (!user) return { user: null };
      const profiles = [];
      for (const p of await repo.profilesByUser(user.id)) {
        const team = p.teamId ? await repo.teamById(p.teamId) : null;
        profiles.push({ ...p, age: ageOf(p.birthDate), team: team?.name ?? null });
      }
      return { user: publicUser(user), usage: await usage(repo, user), profiles };
    }],

    ['POST', '/api/profiles', 'member', async ({ repo, user, body }) => {
      const name = text(body.name, '프로필 이름', 20);
      const birthDate = allowedBirthDate(body.birthDate);
      const level = selfLevel(body);
      // 동시에 요청해도 개수 제한을 넘지 않도록 계정을 잠근다.
      const { plan } = await repo.userById(user.id, { lock: true });
      const limit = PLANS[plan].profiles;
      if ((await repo.profilesByUser(user.id)).length >= limit) fail(403, `현재 요금제는 프로필 ${limit}개까지예요.`);
      const profile = await repo.createProfile({
        userId: user.id, name, birthDate, guardianConsentAt: null,
        trainingDataConsent: body.trainingDataConsent === true, // 선택 동의
        ...level,
      });
      if (profile.trainingDataConsent) await repo.addConsent(profile.id, 'training_data', true);
      return { profile };
    }],

    // 선택 동의는 언제든 켜고 끌 수 있다.
    ['POST', '/api/profiles/:id/consent', 'member', async ({ repo, user, params, body }) => {
      const profile = await ownProfile(repo, user, params.id, { lock: true });
      const granted = body.trainingDataConsent;
      if (typeof granted !== 'boolean') fail(400, '동의 여부를 선택해 주세요.');
      if (granted !== profile.trainingDataConsent) {
        await repo.updateProfile(profile.id, { trainingDataConsent: granted });
        await repo.addConsent(profile.id, 'training_data', granted);
      }
      return { profile: { ...profile, trainingDataConsent: granted } };
    }],

    // 본인 수준은 언제든 다시 적을 수 있다. 레벨은 이 값과 기록으로 다시 계산된다.
    ['POST', '/api/profiles/:id/level', 'member', async ({ repo, user, params, body }) => {
      const profile = await ownProfile(repo, user, params.id, { lock: true });
      const level = selfLevel(body);
      if (!level.sport) fail(400, '배우고 싶은 종목을 골라 주세요.');
      await repo.updateLevel(profile.id, level);
      return { profile: { ...profile, ...level } };
    }],

    // 클럽 탈퇴. 클럽 코치에게 하던 진도 공유가 바로 중단된다.
    ['POST', '/api/profiles/:id/leave-team', 'member', async ({ repo, user, params }) => {
      const profile = await ownProfile(repo, user, params.id, { lock: true });
      if (!profile.teamId) fail(400, '소속된 클럽이 없어요.');
      await repo.updateProfile(profile.id, { teamId: null });
      await repo.addConsent(profile.id, 'club_share', false, profile.teamId);
      return { ok: true };
    }],

    // 프로필 삭제.
    // 월 사용 횟수는 계정에 남는다.
    ['POST', '/api/profiles/:id/delete', 'member', async ({ repo, user, params, body }) => {
      const profile = await ownProfile(repo, user, params.id);
      if (!checkPassword(String(body.password ?? ''), user.password)) fail(400, '비밀번호가 맞지 않아요.');
      await repo.deleteProfile(profile.id);
      return { ok: true };
    }],

    ['GET', '/api/profiles/:id/dashboard', 'member', async ({ repo, user, params }) => {
      const profile = await ownProfile(repo, user, params.id);
      const subs = await repo.submissionsByProfile(profile.id);
      const progress = await repo.progressByProfile(profile.id);
      const assignments = profile.teamId ? await repo.assignmentsByTeam(profile.teamId) : [];
      const weekAgo = kstDay(new Date(Date.now() - 6 * 24 * 3600e3));
      const recent = subs.filter((x) => x.day >= weekAgo);
      return {
        level: levelOf(profile, subs, progress, SKILLS),
        progress: SKILLS.map((k) => ({ skillId: k.id, done: doneLessons(progress, k.id) })),
        submissions: subs.map(named).reverse(),
        assignments: assignable(assignments).map((a) => ({ ...named(a), submitted: subs.some((x) => x.skillId === a.skillId && x.createdAt >= a.createdAt) })),
        weekly: PLANS[user.plan].report ? {
          lessons: progress.filter((p) => p.day >= weekAgo).length,
          practices: recent.length,
          reps: recent.reduce((n, x) => n + x.reps, 0),
        } : null,
      };
    }],

    ['POST', '/api/progress', 'member', async ({ repo, user, body }) => {
      const profile = await ownProfile(repo, user, body.profileId);
      const skill = skillOr404(body.skillId);
      const lesson = skill.lessons.find((l) => l.no === body.lessonNo) ?? fail(404, '강의를 찾을 수 없어요.');
      if (!PLANS[user.plan].allLessons && lesson.no !== 1) fail(403, '무료 요금제는 기술별 첫 강의만 볼 수 있어요.');
      await repo.addProgress(profile.id, skill.id, lesson.no);
      return { done: doneLessons(await repo.progressByProfile(profile.id), skill.id) };
    }],

    ['POST', '/api/submissions', 'member', async ({ repo, user, body }) => {
      const profile = await ownProfile(repo, user, body.profileId);
      const skill = skillOr404(body.skillId);
      if (!skill.ai) fail(400, '이 기술은 AI 분석 지원 대상이 아니에요.');
      const reps = body.reps;
      if (!Number.isInteger(reps) || reps < 1 || reps > 100) fail(400, '반복 횟수는 1~100 사이로 입력해 주세요.');
      const memo = String(body.memo ?? '').replaceAll('\0', '').slice(0, 500);
      const ageGroup = ageOf(profile.birthDate) < 16 ? 'youth' : 'adult';
      const analysis = analyze(skill, { ageGroup });
      // 실제로 분석한 때에만 월 분석 횟수를 차감한다.
      const limit = PLANS[user.plan].analyses;
      if (analysis.status !== 'not_implemented' && !await repo.consumeUsage(user.id, thisMonth(), limit)) {
        fail(403, `이번 달 AI 분석 ${limit}회를 모두 사용했어요.`);
      }
      const submission = await repo.createSubmission({
        profileId: profile.id, skillId: skill.id, reps, memo, ageGroup,
        analysis,
      });
      return { submission: named(submission), usage: await usage(repo, user) };
    }],

    ['POST', '/api/reviews', 'member', async ({ repo, user, body }) => {
      needVerified(user);
      const sub = await repo.submissionById(body.submissionId);
      const owner = sub && await repo.profileById(sub.profileId);
      if (!owner || owner.userId !== user.id) fail(404, '연습 기록을 찾을 수 없어요.');
      const dueAt = new Date(Date.now() + COACH_REVIEW.hours * 3600e3).toISOString();
      const review = await repo.createReview(sub.id, COACH_REVIEW.price, dueAt) ?? fail(409, '이미 리뷰를 신청했어요.');
      return { review };
    }],

    // 모든 역할이 쓴다. 바꾸면 다른 기기의 로그인은 모두 끊고, 지금 기기만 새로 로그인한다.
    ['POST', '/api/account/password', null, async ({ repo, user, body, res }) => {
      if (!user) fail(401, '로그인이 필요해요.');
      const account = await repo.userById(user.id, { lock: true });
      if (!checkPassword(String(body.password ?? ''), account.password)) fail(400, '현재 비밀번호가 맞지 않아요.');
      const next = text(body.newPassword, '새 비밀번호');
      if (next.length < 8) fail(400, '비밀번호는 8자 이상이어야 해요.');
      if (checkPassword(next, account.password)) fail(400, '지금과 다른 비밀번호를 입력해 주세요.');
      await repo.updatePassword(user.id, hashPassword(next));
      await repo.deleteEmailTokens(user.id);
      await repo.deleteSessions(user.id);
      res.token = await startSession(repo, user);
      return { ok: true };
    }],

    // 가입하지 않은 주소에도 똑같이 답해, 여기서는 가입 여부를 알 수 없게 한다.
    ['POST', '/api/password/forgot', null, async ({ repo, body, res }) => {
      needMail();
      const user = await repo.userByEmail(loginEmail(body));
      if (user) await queueMail(repo, res, user, 'reset');
      return { ok: true };
    }],

    // 메일 링크를 연 사람은 그 주소의 주인이므로 이메일 인증도 함께 처리한다.
    ['POST', '/api/password/reset', null, async ({ repo, body }) => {
      const next = text(body.newPassword, '새 비밀번호');
      if (next.length < 8) fail(400, '비밀번호는 8자 이상이어야 해요.');
      const userId = await repo.takeEmailToken(String(body.token ?? ''), 'reset')
        ?? fail(400, '링크가 만료되었거나 이미 사용했어요. 다시 요청해 주세요.');
      await repo.updatePassword(userId, hashPassword(next));
      await repo.markEmailVerified(userId);
      await repo.deleteSessions(userId);
      await repo.deleteEmailTokens(userId);
      return { ok: true };
    }],

    ['POST', '/api/email/send-verification', 'member', async ({ repo, user, res }) => {
      needMail();
      if (user.emailVerified) fail(400, '이미 인증한 이메일이에요.');
      if (!await queueMail(repo, res, user, 'verify')) fail(429, '지금은 메일을 보낼 수 없어요. 내일 다시 시도해 주세요.');
      res.mail.required = true;
      return { ok: true };
    }],

    // 메일 검사 프로그램이 링크를 미리 열어도 인증되지 않도록, 화면의 버튼이 이 요청을 보낸다.
    ['POST', '/api/email/verify', null, async ({ repo, body }) => {
      const userId = await repo.takeEmailToken(String(body.token ?? ''), 'verify')
        ?? fail(400, '링크가 만료되었거나 이미 사용했어요. 계정 관리에서 다시 받아 주세요.');
      await repo.markEmailVerified(userId);
      return { ok: true };
    }],

    // 연습 기록 삭제. 딸린 코치 리뷰와 영상도 함께 지운다. 차감한 횟수는 되돌리지 않는다.
    ['POST', '/api/submissions/:id/delete', 'member', async ({ repo, user, params }) => {
      const sub = await repo.submissionById(params.id);
      const owner = sub && await repo.profileById(sub.profileId);
      if (!owner || owner.userId !== user.id) fail(404, '연습 기록을 찾을 수 없어요.');
      await repo.deleteSubmission(sub.id);
      return { ok: true };
    }],

    // 계정과 딸린 데이터를 모두 지운다. 실결제를 붙이면 법정 보관 대상 거래 기록은 따로 남겨야 한다.
    ['POST', '/api/account/delete', 'member', async ({ repo, user, body, res }) => {
      if (!checkPassword(String(body.password ?? ''), user.password)) fail(400, '비밀번호가 맞지 않아요.');
      await repo.deleteUser(user.id);
      res.token = '';
      return { ok: true };
    }],

    // 결제는 모의 처리. 실제 PG 연동 전까지 과금이 일어나지 않는다.
    ['POST', '/api/subscription', 'member', async ({ repo, user, body }) => {
      if (!Object.hasOwn(PLANS, body.plan)) fail(400, '알 수 없는 요금제예요.');
      const billing = body.billing === 'yearly' ? 'yearly' : 'monthly';
      await repo.updatePlan(user.id, body.plan, billing);
      return { user: publicUser({ ...user, plan: body.plan, billing }) };
    }],

    // 동호인이 직접 만드는 팀. 만든 사람이 첫 팀원이 되고, 초대 코드로 사람을 부른다.
    ['POST', '/api/teams', 'member', async ({ repo, user, body }) => {
      needVerified(user);
      const profile = await ownProfile(repo, user, body.profileId, { lock: true });
      if (body.shareConsent !== true) fail(400, '팀원에게 이름과 연습 횟수가 보이는 데 동의해야 해요.');
      if ((await repo.teamsByOwner(user.id)).length >= MEMBER_TEAMS) fail(403, `팀은 ${MEMBER_TEAMS}개까지 만들 수 있어요.`);
      const team = await repo.createTeam({ ownerId: user.id, name: text(body.name, '팀 이름', 30), code: newId().slice(0, 6).toUpperCase() });
      if (profile.teamId) await repo.addConsent(profile.id, 'club_share', false, profile.teamId);
      await repo.updateProfile(profile.id, { teamId: team.id });
      await repo.addConsent(profile.id, 'club_share', true, team.id);
      return { team: { id: team.id, name: team.name } };
    }],

    // 초대 링크를 연 사람에게 어떤 팀인지 보여 준다. 코드를 모르면 알 수 없다.
    ['POST', '/api/teams/lookup', 'member', async ({ repo, body }) => {
      const code = String(body.code ?? '').replaceAll('\0', '').trim().toUpperCase();
      const team = await repo.teamByCode(code) ?? fail(404, '초대 코드를 확인해 주세요.');
      return { team: { name: team.name, members: (await repo.profilesByTeam(team.id)).length, seats: CLUB_LICENSE.seats } };
    }],

    // 내 팀. 팀원이 만든 팀은 서로의 연습 현황을 보고, 클럽 코치가 만든 팀은 코치만 본다.
    ['GET', '/api/profiles/:id/team', 'member', async ({ repo, user, params }) => {
      const profile = await ownProfile(repo, user, params.id);
      const team = profile.teamId ? await repo.teamById(profile.teamId) : null;
      if (!team) return { team: null };
      const owner = await repo.userById(team.ownerId);
      const peerRun = owner?.role === 'member';
      const weekAgo = kstDay(new Date(Date.now() - 6 * 24 * 3600e3));
      const members = await repo.profilesByTeam(team.id);
      const rows = [];
      if (peerRun) {
        for (const p of members) {
          const subs = await repo.submissionsByProfile(p.id);
          rows.push({ name: p.name, me: p.id === profile.id, weekPractices: subs.filter((x) => x.day >= weekAgo).length, practices: subs.length });
        }
      }
      return {
        team: {
          name: team.name, peerRun, isOwner: team.ownerId === user.id, code: team.ownerId === user.id ? team.code : null,
          members: members.length, seats: CLUB_LICENSE.seats, roster: rows,
        },
      };
    }],

    ['POST', '/api/teams/join', 'member', async ({ repo, user, body }) => {
      needVerified(user);
      const profile = await ownProfile(repo, user, body.profileId, { lock: true });
      const code = String(body.code ?? '').replaceAll('\0', '').trim().toUpperCase();
      // 정원을 넘지 않도록 팀을 잠근다.
      const team = await repo.teamByCode(code, { lock: true }) ?? fail(404, '초대 코드를 확인해 주세요.');
      if (body.shareConsent !== true) fail(400, '클럽 코치에게 진도를 공유하는 데 동의해야 해요.');
      if (profile.teamId !== team.id) {
        if ((await repo.profilesByTeam(team.id)).length >= CLUB_LICENSE.seats) fail(403, '팀 정원이 가득 찼어요.');
        if (profile.teamId) await repo.addConsent(profile.id, 'club_share', false, profile.teamId);
        await repo.updateProfile(profile.id, { teamId: team.id });
        await repo.addConsent(profile.id, 'club_share', true, team.id);
      }
      return { team: team.name };
    }],

    ['GET', '/api/coach/reviews', 'coach', async ({ repo, user }) => ({
      reviews: (await repo.reviewsBySport(user.sport))
        .map(({ birthDate, ...r }) => ({ ...named(r), age: ageOf(birthDate) }))
        .reverse(),
    })],

    ['POST', '/api/coach/reviews/:id', 'coach', async ({ repo, user, params, body }) => {
      const review = await repo.reviewById(params.id, { lock: true }) ?? fail(404, '리뷰를 찾을 수 없어요.');
      const sub = await repo.submissionById(review.submissionId);
      if (findSkill(sub.skillId)?.sport !== user.sport) fail(403, '담당 종목이 아니에요.');
      if (review.comment) fail(409, '이미 답변한 리뷰예요.');
      return {
        review: await repo.answerReview(review.id, {
          coachId: user.id, coachName: user.name,
          comment: text(body.comment, '코멘트', 1000),
          payout: Math.round(review.price * COACH_REVIEW.coachShare),
        }),
      };
    }],

    ['GET', '/api/club/teams', 'club', async ({ repo, user }) => {
      const teams = [];
      const weekAgo = kstDay(new Date(Date.now() - 6 * 24 * 3600e3));
      for (const team of await repo.teamsByOwner(user.id)) {
        const players = [];
        for (const p of await repo.profilesByTeam(team.id)) {
          const subs = await repo.submissionsByProfile(p.id);
          players.push({
            name: p.name,
            age: ageOf(p.birthDate),
            lessons: (await repo.progressByProfile(p.id)).length,
            practices: subs.length,
            weekPractices: subs.filter((x) => x.day >= weekAgo).length,
          });
        }
        teams.push({ ...team, assignments: assignable(await repo.assignmentsByTeam(team.id)).map(named), players });
      }
      return { teams };
    }],

    ['POST', '/api/club/teams', 'club', async ({ repo, user, body }) => ({
      team: await repo.createTeam({ ownerId: user.id, name: text(body.name, '팀 이름', 30), code: newId().slice(0, 6).toUpperCase() }),
    })],

    ['POST', '/api/club/assignments', 'club', async ({ repo, user, body }) => {
      const team = await repo.teamById(body.teamId);
      if (!team || team.ownerId !== user.id) fail(404, '팀을 찾을 수 없어요.');
      const skill = skillOr404(body.skillId);
      if (!skill.ai) fail(400, '연습 기록을 남길 수 있는 기술만 과제로 낼 수 있어요.');
      return { assignment: await repo.createAssignment(team.id, skill.id) };
    }],
  ].map(([method, path, role, handler]) => ({
    method, role, handler,
    pattern: new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
  }));

  // 처리하기 전에 시도를 먼저 센다. 요청이 실패해 되돌려져도 횟수는 남아야 하므로 별도 트랜잭션이다.
  // 한도를 넘은 요청은 되돌려지므로 횟수가 더 늘지 않는다.
  const countAttempt = (path, body, token, ip) => store.tx(async (repo) => {
    const limits = limitsFor(path, body, await repo.userBySession(token), ip);
    for (const { key, max, windowMs } of limits) {
      if (await repo.hitLimit(key, windowMs) > max) fail(429, '시도가 너무 많아요. 잠시 뒤에 다시 시도해 주세요.');
    }
    return limits;
  });

  return async function handle(method, path, body, token, ip = 'local') {
    const route = routes.find((r) => r.method === method && r.pattern.test(path)) ?? fail(404, '없는 경로예요.');
    const params = path.match(route.pattern).groups ?? {};
    const limits = method === 'POST' ? await countAttempt(path, body, token, ip) : [];
    const res = {};
    const data = await store.tx(async (repo) => {
      const user = await repo.userBySession(token);
      if (route.role) {
        if (!user) fail(401, '로그인이 필요해요.');
        if (user.role !== route.role) fail(403, '권한이 없어요.');
      }
      const result = await route.handler({ repo, user, body, token, res, params, ip });
      for (const { key, onSuccess } of limits) {
        if (onSuccess === 'clear') await repo.clearLimit(key);
        if (onSuccess === 'release') await repo.releaseLimit(key);
      }
      return result;
    });
    if (res.mail) {
      const { required, ...message } = res.mail;
      try {
        await mail.send(message);
      } catch (err) {
        console.error(err.message);
        if (required) fail(502, '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      }
    }
    return { data, token: res.token };
  };
}
