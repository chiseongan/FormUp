import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.js';
import { createMemoryStore } from '../lib/store-memory.js';
import { openEmbedded, sslOptions } from '../lib/store-pg.js';
import { seedDemo } from '../lib/seed.js';
import { createStaff } from '../lib/staff.js';
import { createMailer } from '../lib/mailer.js';
import { SKILLS } from '../lib/catalog.js';
import { streakOf, lessonStage, render } from '../public/ui.js';
import { memoryStorage, gcsStorage } from '../lib/video-storage.js';
import { createConverter, convertArgs } from '../lib/transcode.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const STORES = {
  메모리: async () => createMemoryStore(),
  PostgreSQL: async () => {
    const store = await openEmbedded();
    await store.migrate();
    return store;
  },
};

// 시나리오를 저장소마다 한 번씩 실행한다.
const scenario = (name, run) => {
  for (const [kind, open] of Object.entries(STORES)) {
    test(`[${kind}] ${name}`, async (t) => run(await setup(t, await open())));
  }
};

async function setup(t, store, options) {
  await seedDemo(store);
  const server = createServer(store, options).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(async () => {
    server.close();
    await store.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const client = () => {
    let cookie = '';
    return async (path, body, expected = 200) => {
      const res = await fetch(`${base}/api${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', cookie },
        body: body && JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const data = await res.json();
      assert.equal(res.status, expected, `${path}: ${JSON.stringify(data)}`);
      return data;
    };
  };
  return { base, client };
}

test('연속 연습: 7일 중 이틀까지 쉬어도 이어진다', () => {
  const today = (ago = 0) => String(ago);
  const run = (...agos) => streakOf(new Set(agos.map(String)), today);
  assert.equal(run(), 0);
  assert.equal(run(0), 1);
  assert.equal(run(1, 2), 2); // 오늘은 아직 쉰 날이 아니다
  assert.equal(run(0, 3, 4), 3); // 이틀 쉼
  assert.equal(run(0, 4, 5), 1); // 사흘 쉼
});

test('기본 던지기는 정해 둔 강의 제목과 체크포인트 연결을 쓴다', () => {
  const throwing = SKILLS.find((s) => s.id === 'baseball.overhand_throw');
  assert.equal(throwing.name, '기본 던지기');
  assert.equal(throwing.lessons[2].title, '팔: 큰 L자 만들기');
  assert.deepEqual(throwing.checkpoints.map((c) => [c.label, c.lessonNo]), [['앞발 방향', 2], ['팔꿈치 높이', 3], ['체중 이동', 4]]);
});

test('정적 파일은 압축해 보내고, 바뀌지 않았으면 304로 답한다', async (t) => {
  const { base } = await setup(t, createMemoryStore());
  const first = await fetch(`${base}/app.js`, { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(first.headers.get('content-encoding'), 'gzip');
  assert.equal(first.headers.get('cache-control'), 'no-cache');
  assert.match(await first.text(), /import/);
  // fetch 가 조건부 요청을 캐시 동작으로 바꾸지 않도록 cache 를 끈다.
  const again = await fetch(`${base}/app.js`, { cache: 'no-store', headers: { 'If-None-Match': first.headers.get('etag') } });
  assert.equal(again.status, 304);
  const icon = await fetch(`${base}/icon-192.png`);
  assert.equal(icon.headers.get('content-encoding'), null);
});

test('공유 미리보기 태그, robots.txt, 상태 확인 경로', async (t) => {
  const { base } = await setup(t, createMemoryStore());
  const page = await (await fetch(`${base}/`)).text();
  assert.match(page, new RegExp(`<meta property="og:image" content="${base}/og.png">`));
  assert.match(page, /<meta name="description" content="[^"]+">/);
  assert.ok(!page.includes('__ORIGIN__'));
  const image = await fetch(`${base}/og.png`);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal((await image.arrayBuffer()).byteLength > 1000, true);
  const robots = await fetch(`${base}/robots.txt`);
  assert.match(await robots.text(), /Disallow: \/api\//);
  for (const route of ['/healthz', '/health']) {
    const health = await fetch(`${base}${route}`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('cache-control'), 'no-store');
  }
});

test('강의 사진 카드가 있으면 넘기는 화면, 없으면 준비 중 표시', () => {
  const skill = SKILLS[0];
  const empty = render(lessonStage(skill, skill.lessons[0]));
  assert.match(empty, /사진 카드 준비 중/);
  assert.ok(SKILLS.every((s) => s.lessons.every((l) => Array.isArray(l.cards))));
  const lesson = { no: 1, title: '시험', cards: [{ src: '/lessons/a.webp', caption: '<b>하나</b>' }, { src: '/lessons/b.webp', caption: '둘' }] };
  const shown = render(lessonStage(skill, lesson));
  assert.equal(shown.match(/<figure>/g).length, 2);
  assert.match(shown, /1 \/ 2/);
  assert.ok(!shown.includes('<b>')); // 설명 글은 이스케이프된다
  const one = render(lessonStage(skill, { ...lesson, cards: lesson.cards.slice(0, 1) }));
  assert.ok(!one.includes('cards-nav'));
});

test('강의 시범 클립: 축구·야구·농구 시범 클립이 있고, 영상은 범위 요청으로 나눠 받는다', async (t) => {
  const { base } = await setup(t, createMemoryStore());
  const clipped = SKILLS.flatMap((s) => s.lessons.filter((l) => l.clip).map((l) => `${s.id}.${l.no}`));
  assert.deepEqual(clipped, ['soccer.inside_pass.1', 'soccer.instep_kick.1', 'soccer.inside_trap.1', 'soccer.outside_dribble.1', 'soccer.scissors.1', 'baseball.batting.1', 'baseball.overhand_throw.1', 'baseball.pitching.1', 'baseball.grounder.1', 'baseball.fly_ball.1', 'basketball.jump_shot.1', 'basketball.layup.1', 'basketball.chest_pass.1', 'basketball.one_hand_dribble.1', 'basketball.two_hand_dribble.1']);
  for (const key of clipped) {
    const [sport, name, no] = key.split('.');
    const clip = SKILLS.find((s) => s.id === `${sport}.${name}`).lessons[Number(no) - 1].clip;
    assert.equal(clip.points.length, 5, key);
    assert.ok(clip.frontName && clip.frontSub, key);
    assert.ok(clip.points.every((p) => ['side', 'front'].includes(p.view) && p.t > 0 && p.t < clip.duration && p.title && p.body && p.miss), key);
    assert.ok(clip.marks.length >= 3 && clip.marks.every((m) => m.t > 0 && m.t < clip.duration && m.label), key);
    for (const view of [clip.side, clip.front]) {
      const video = await fetch(`${base}${view.src}`);
      assert.equal(video.status, 200, view.src);
      assert.equal(video.headers.get('content-type'), 'video/mp4');
      assert.ok((await video.arrayBuffer()).byteLength > 100_000, view.src);
      const poster = await fetch(`${base}${view.poster}`);
      assert.equal(poster.headers.get('content-type'), 'image/jpeg', view.poster);
    }
  }
  const clip = SKILLS[0].lessons[0].clip;
  const full = await fetch(`${base}${clip.side.src}`);
  assert.equal(full.headers.get('accept-ranges'), 'bytes');
  const size = (await full.arrayBuffer()).byteLength;
  const part = await fetch(`${base}${clip.front.src}`, { headers: { Range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.match(part.headers.get('content-range'), /^bytes 0-99\/\d+$/);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  assert.equal((await fetch(`${base}${clip.side.src}`, { headers: { Range: `bytes=${size + 10}-` } })).status, 416);
  assert.equal((await fetch(`${base}/lessons/none.mp4`)).status, 404);
  assert.equal((await fetch(`${base}/lessons/..%2Fserver.js`)).status, 404);
});

test('기술마다 강의 제목 6개가 따로 있다', () => {
  assert.ok(SKILLS.every((s) => s.lessons.length === 6 && s.lessons.every((l) => l.title)));
  assert.equal(new Set(SKILLS.flatMap((s) => s.lessons.map((l) => l.title))).size, SKILLS.length * 6);
});

test('만 14세 이상만 가입하고, 생년월일을 받으면 본인 프로필이 생긴다', async (t) => {
  const { client } = await setup(t, createMemoryStore());
  const me = client();
  const form = { email: 'a@test.kr', password: 'password1', name: '본인', ageConfirmed: true };
  await me('/signup', { ...form, birthDate: '2016-03-01' }, 400);
  const born = (years) => `${new Date().getFullYear() - years}-01-01`;
  await me('/signup', { ...form, birthDate: born(15) });
  assert.deepEqual((await me('/me')).profiles.map((p) => p.name), ['본인']);
});

test('가입할 때 적은 수준으로 시작 레벨이 정해지고, 연습과 강의 기록으로 오른다', async (t) => {
  const { client } = await setup(t, createMemoryStore());
  const me = client();
  const form = { email: 'l@test.kr', password: 'password1', name: '본인', ageConfirmed: true, birthDate: '1990-01-01' };
  await me('/signup', { ...form, sport: 'tennis', career: 'none' }, 400); // 없는 종목
  await me('/signup', { ...form, sport: 'soccer', career: 'pro' }, 400); // 없는 경험
  await me('/signup', { ...form, sport: 'soccer', career: 'high', years: -1 }, 400);
  await me('/signup', { ...form, sport: 'soccer', career: 'high', years: 3 });
  const [profile] = (await me('/me')).profiles;
  assert.equal(profile.career, 'high');
  const first = (await me(`/profiles/${profile.id}/dashboard`)).level;
  // 등급은 경력으로 정한 임시 등급, 활동 레벨은 기록이 없으면 Lv.1
  assert.deepEqual(first.grade, { index: 9, name: '세미프로 1', placing: true, veteran: true });
  assert.equal(first.level, 1);
  assert.equal(first.xp, 0);
  assert.deepEqual(first.skills.map((k) => k.mastery), [0, 0, 0, 0, 0]); // 축구 기술만, 기록이 없으면 0

  await me('/progress', { profileId: profile.id, skillId: 'soccer.inside_pass', lessonNo: 1 });
  await me('/progress', { profileId: profile.id, skillId: 'basketball.layup', lessonNo: 1 }); // 다른 종목은 세지 않는다
  await me('/submissions', { profileId: profile.id, skillId: 'soccer.inside_pass', reps: 10 });
  const after = (await me(`/profiles/${profile.id}/dashboard`)).level;
  assert.equal(after.xp, 35);
  assert.equal(after.week.practiceXp, 20);
  assert.equal(after.week.lessonXp, 15);
  assert.equal(after.grade.name, '세미프로 1'); // 활동으로 등급이 오르지 않는다
  assert.ok(after.skills.find((k) => k.skillId === 'soccer.inside_pass').mastery > 0);

  // 경험을 다시 적으면 임시 등급만 바뀌고 쌓은 XP는 그대로다.
  await me(`/profiles/${profile.id}/level`, { sport: 'soccer', career: 'none', years: 9 });
  const reset = (await me(`/profiles/${profile.id}/dashboard`)).level;
  assert.equal(reset.grade.name, '루키 1');
  assert.equal(reset.grade.veteran, false);
  assert.equal(reset.xp, 35);
  await me(`/profiles/${profile.id}/level`, { sport: 'soccer', career: 'college', years: 2 });
  assert.equal((await me(`/profiles/${profile.id}/dashboard`)).level.grade.name, '세미프로 3');
  // 수준을 안 적은 프로필은 레벨이 없다.
  const plain = client();
  await plain('/signup', { ...form, email: 'n@test.kr' });
  const [bare] = (await plain('/me')).profiles;
  assert.equal((await plain(`/profiles/${bare.id}/dashboard`)).level, null);
});

test('계획서의 MVP 범위: 15개 기술, AI 분석 8개', () => {
  assert.equal(SKILLS.length, 15);
  assert.equal(SKILLS.filter((s) => s.ai).length, 8);
});

test('동호인이 직접 팀을 만들고 초대 코드로 부르면 서로 연습 현황을 본다', async (t) => {
  const { client } = await setup(t, createMemoryStore());
  const mk = async (email, name) => {
    const c = client();
    await c('/signup', { email, password: 'password1', name, ageConfirmed: true, birthDate: '1990-01-01' });
    const profile = (await c('/me')).profiles[0];
    return { c, profile };
  };
  const a = await mk('a@test.kr', '팀장');
  const b = await mk('b@test.kr', '팀원');
  const out = await mk('c@test.kr', '외부인');
  await a.c('/teams', { profileId: a.profile.id, name: '새벽 FC' }, 400); // 공유 동의 없음
  const { team } = await a.c('/teams', { profileId: a.profile.id, name: '새벽 FC', shareConsent: true });
  const mine = (await a.c(`/profiles/${a.profile.id}/team`)).team;
  assert.equal(mine.isOwner, true);
  assert.equal(mine.members, 1);
  assert.equal(mine.code.length, 6);
  // 초대 링크를 연 사람은 팀 이름과 인원만 본다.
  assert.deepEqual(Object.keys((await b.c('/teams/lookup', { code: mine.code.toLowerCase() })).team).sort(), ['members', 'name', 'seats']);
  await b.c('/teams/lookup', { code: 'ZZZZZZ' }, 404);
  await b.c('/teams/join', { profileId: b.profile.id, code: mine.code, shareConsent: true });
  await b.c('/submissions', { profileId: b.profile.id, skillId: 'basketball.jump_shot', reps: 5 });
  const view = (await a.c(`/profiles/${a.profile.id}/team`)).team;
  assert.equal(view.members, 2);
  assert.deepEqual(view.roster.map((m) => [m.name, m.practices]), [['팀장', 0], ['팀원', 1]]);
  assert.ok(view.roster.every((m) => !('age' in m)));
  const seen = (await b.c(`/profiles/${b.profile.id}/team`)).team;
  assert.equal(seen.code, null); // 팀원에게 초대 코드는 보이지 않는다
  assert.equal(seen.name, team.name);
  assert.equal((await out.c(`/profiles/${out.profile.id}/team`)).team, null);
  await out.c(`/profiles/${a.profile.id}/team`, undefined, 404); // 남의 프로필
  await a.c('/teams', { profileId: a.profile.id, name: '둘째', shareConsent: true });
  await a.c('/teams', { profileId: a.profile.id, name: '셋째', shareConsent: true });
  await a.c('/teams', { profileId: a.profile.id, name: '넷째', shareConsent: true }, 403); // 팀은 3개까지
});

scenario('가입 → 동의 → 학습 → 기록 → 코치 리뷰 → 클럽', async ({ base, client }) => {
  const parent = client();

  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '학부모', ageConfirmed: true, role: 'coach' });
  assert.equal((await parent('/me')).user.role, 'member');
  await parent('/coach/reviews', undefined, 403);

  const child = { name: '본인', birthDate: '1990-03-01' };
  await parent('/profiles', { ...child, birthDate: '2016-03-01' }, 400); // 미성년자
  const { profile } = await parent('/profiles', { ...child });
  await parent('/profiles', { ...child }, 403); // 무료는 1개

  const target = { profileId: profile.id, skillId: 'basketball.jump_shot' };
  await parent('/progress', { ...target, lessonNo: 1 });
  await parent('/progress', { ...target, lessonNo: 2 }, 403);

  const { submission } = await parent('/submissions', { ...target, reps: 5 });
  assert.equal(submission.analysis.status, 'not_implemented');
  assert.ok(submission.analysis.checkpoints.every((c) => c.score === null));
  await parent('/submissions', { ...target, reps: 5 });
  await parent('/submissions', { ...target, reps: 5 }); // 분석 미구현: 무료 월 2회를 넘겨도 기록된다
  assert.equal((await parent('/me')).usage.used, 0);
  await parent('/subscription', { plan: 'basic' });
  await parent('/progress', { ...target, lessonNo: 2 });

  const { review } = await parent('/reviews', { submissionId: submission.id });
  const soccer = client();
  await soccer('/login', { email: 'coach.soccer@demo.kr', password: 'demo1234' });
  await soccer(`/coach/reviews/${review.id}`, { comment: '타 종목' }, 403);
  const coach = client();
  await coach('/login', { email: 'coach.basketball@demo.kr', password: 'demo1234' });
  const answered = await coach(`/coach/reviews/${review.id}`, { comment: '팔꿈치를 모아 보세요.' });
  assert.equal(answered.review.payout, 9000);

  const club = client();
  await club('/login', { email: 'club@demo.kr', password: 'demo1234' });
  const { team } = await club('/club/teams', { name: '테스트 FC' });
  await parent('/teams/join', { profileId: profile.id, code: team.code }, 400); // 공유 동의 없음
  await parent('/teams/join', { profileId: profile.id, code: team.code, shareConsent: true });
  await club('/club/assignments', { teamId: team.id, skillId: target.skillId });
  const noRecord = SKILLS.find((s) => !s.ai);
  await club('/club/assignments', { teamId: team.id, skillId: noRecord.id }, 400);
  const [player] = (await club('/club/teams')).teams[0].players;
  assert.equal(player.practices, 3);
  assert.equal(player.weekPractices, 3);

  // 다른 계정은 남의 프로필을 볼 수 없다
  const other = client();
  await other('/signup', { email: 'o@test.kr', password: 'password1', name: '타인', ageConfirmed: true });
  await other(`/profiles/${profile.id}/dashboard`, undefined, 404);

  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/lib/api.js`)).status, 404);

  // 설치형 웹앱에 필요한 파일
  const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json();
  for (const file of ['/sw.js', ...manifest.icons.map((i) => i.src)]) {
    assert.equal((await fetch(new URL(file, `${base}/`))).status, 200, file);
  }
});

scenario('비밀번호를 바꾸면 다른 기기는 로그아웃되고 새 비밀번호만 통한다', async ({ client }) => {
  const phone = client();
  const laptop = client();
  const login = { email: 'p@test.kr', password: 'password1' };
  await phone('/signup', { ...login, name: '보호자', ageConfirmed: true });
  await laptop('/login', login);
  await client()('/account/password', { password: 'password1', newPassword: 'password2' }, 401);
  await phone('/account/password', { password: 'wrong-password', newPassword: 'password2' }, 400);
  await phone('/account/password', { password: 'password1', newPassword: 'short' }, 400);
  await phone('/account/password', { password: 'password1', newPassword: 'password1' }, 400);
  await phone('/account/password', { password: 'password1', newPassword: 'password2' });
  assert.equal((await phone('/me')).user.email, login.email);
  assert.equal((await laptop('/me')).user, null);
  await laptop('/login', login, 401);
  await laptop('/login', { ...login, password: 'password2' });
});

// 보낸 메일을 모아 두는 가짜 발송기
const outbox = () => {
  const sent = [];
  return {
    sent,
    mail: { appUrl: 'https://formup.test', async send(m) { sent.push(m); } },
    token: (kind) => new RegExp(`https://formup\\.test/#/${kind}/([\\w-]+)`).exec(sent.at(-1).text)[1],
  };
};

for (const [kind, open] of Object.entries(STORES)) {
  test(`[${kind}] 이메일 인증과 비밀번호 재설정`, async (t) => {
    const { sent, mail, token } = outbox();
    const { client } = await setup(t, await open(), { mail });
    const parent = client();
    const login = { email: 'p@test.kr', password: 'password1' };
    await parent('/signup', { ...login, name: '보호자', ageConfirmed: true });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, login.email);
    const first = token('verify');

    // 인증 전에는 리뷰 신청과 클럽 참여를 할 수 없다
    const { profile } = await parent('/profiles', { name: '아이', birthDate: '1990-03-01' });
    const { submission } = await parent('/submissions', { profileId: profile.id, skillId: 'basketball.jump_shot', reps: 5 });
    await parent('/reviews', { submissionId: submission.id }, 403);
    await parent('/teams/join', { profileId: profile.id, code: 'ABC123', shareConsent: true }, 403);

    // 다시 받으면 이전 링크는 쓸 수 없다
    await parent('/email/send-verification', {});
    await client()('/email/verify', { token: first }, 400);
    await client()('/password/reset', { token: token('verify'), newPassword: 'password2' }, 400); // 용도가 다른 토큰
    await client()('/email/verify', { token: token('verify') });
    assert.equal((await parent('/me')).user.emailVerified, true);
    await parent('/reviews', { submissionId: submission.id });

    // 없는 주소에도 같은 답을 하고 메일은 보내지 않는다
    const stranger = client();
    const before = sent.length;
    assert.deepEqual(await stranger('/password/forgot', { email: 'none@test.kr' }), { ok: true });
    assert.equal(sent.length, before);
    assert.deepEqual(await stranger('/password/forgot', { email: 'P@test.kr' }), { ok: true });
    const reset = token('reset');
    await stranger('/password/reset', { token: reset, newPassword: 'short' }, 400);
    await stranger('/password/reset', { token: reset, newPassword: 'password2' });
    await stranger('/password/reset', { token: reset, newPassword: 'password3' }, 400); // 한 번만
    assert.equal((await parent('/me')).user, null); // 기존 로그인은 끊긴다
    await stranger('/login', login, 401);
    await stranger('/login', { ...login, password: 'password2' });

    // 같은 주소로 반복 요청하면 제한된다
    await stranger('/password/forgot', { email: login.email });
    await stranger('/password/forgot', { email: login.email });
    await stranger('/password/forgot', { email: login.email }, 429);
  });
}

scenario('메일 설정이 없으면 재설정을 끄고, 인증 없이도 쓸 수 있다', async ({ client }) => {
  const c = client();
  assert.equal((await c('/catalog')).mail, false);
  await c('/password/forgot', { email: 'p@test.kr' }, 503);
});

scenario('연습 기록 삭제는 본인 것만, 코치 리뷰도 함께 사라진다', async ({ client }) => {
  const parent = client();
  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  const { profile } = await parent('/profiles', { name: '아이', birthDate: '1990-03-01' });
  const { submission } = await parent('/submissions', { profileId: profile.id, skillId: 'basketball.jump_shot', reps: 5 });
  await parent('/reviews', { submissionId: submission.id });
  const other = client();
  await other('/signup', { email: 'o@test.kr', password: 'password1', name: '타인', ageConfirmed: true });
  await other(`/submissions/${submission.id}/delete`, {}, 404);
  await parent(`/submissions/${submission.id}/delete`, {});
  await parent(`/submissions/${submission.id}/delete`, {}, 404);
  assert.equal((await parent(`/profiles/${profile.id}/dashboard`)).submissions.length, 0);
  const coach = client();
  await coach('/login', { email: 'coach.basketball@demo.kr', password: 'demo1234' });
  assert.equal((await coach('/coach/reviews')).reviews.length, 0);
});

test('메일 발송 설정: 업체별 요청 형식, 설정이 모자라면 시작하지 않는다', async () => {
  assert.equal(createMailer({}), null);
  assert.throws(() => createMailer({ RESEND_API_KEY: 'k' }), /MAIL_FROM/);
  const calls = [];
  const request = async (url, options) => { calls.push([url, options]); return { ok: calls.length < 3, status: 401 }; };
  const base = { MAIL_FROM: 'no-reply@formup.test', APP_URL: 'https://formup.test/' };
  const message = { to: 'a@test.kr', subject: '제목', text: '본문' };
  const resend = createMailer({ ...base, RESEND_API_KEY: 'k1\n' }, request);
  assert.equal(resend.appUrl, 'https://formup.test');
  await resend.send(message);
  await createMailer({ ...base, BREVO_API_KEY: 'k2' }, request).send(message);
  assert.equal(calls[0][1].headers.Authorization, 'Bearer k1');
  assert.deepEqual(JSON.parse(calls[0][1].body).to, ['a@test.kr']);
  assert.equal(calls[1][1].headers['api-key'], 'k2');
  assert.deepEqual(JSON.parse(calls[1][1].body).to, [{ email: 'a@test.kr' }]);
  await assert.rejects(resend.send(message), /401/);
});

scenario('계정 삭제는 본인 데이터만 모두 지운다', async ({ client }) => {
  const join = async (email) => {
    const c = client();
    await c('/signup', { email, password: 'password1', name: '보호자', ageConfirmed: true });
    const { profile } = await c('/profiles', { name: '아이', birthDate: '1990-03-01' });
    const target = { profileId: profile.id, skillId: 'basketball.jump_shot' };
    await c('/progress', { ...target, lessonNo: 1 });
    const { submission } = await c('/submissions', { ...target, reps: 5 });
    await c('/reviews', { submissionId: submission.id });
    return c;
  };
  const gone = await join('gone@test.kr');
  const stay = await join('stay@test.kr');

  await gone('/account/delete', { password: 'wrong-password' }, 400);
  await gone('/account/delete', { password: 'password1' });
  assert.equal((await gone('/me')).user, null);
  await gone('/login', { email: 'gone@test.kr', password: 'password1' }, 401);
  assert.equal((await stay('/me')).profiles.length, 1);

  const coach = client();
  await coach('/login', { email: 'coach.basketball@demo.kr', password: 'demo1234' });
  assert.equal((await coach('/coach/reviews')).reviews.length, 1);
  await coach('/account/delete', { password: 'demo1234' }, 403);

  // 같은 이메일로 다시 가입하면 빈 계정이다
  await gone('/signup', { email: 'gone@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  assert.equal((await gone('/me')).profiles.length, 0);
});

scenario('동의 철회, 클럽 탈퇴, 프로필 삭제', async ({ client }) => {
  const club = client();
  await club('/login', { email: 'club@demo.kr', password: 'demo1234' });
  const { team } = await club('/club/teams', { name: '테스트 FC' });

  const parent = client();
  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  const child = { name: '아이', birthDate: '1990-03-01', trainingDataConsent: true };
  const { profile } = await parent('/profiles', child);
  const base = `/profiles/${profile.id}`;
  const target = { profileId: profile.id, skillId: 'basketball.jump_shot' };
  await parent('/teams/join', { profileId: profile.id, code: team.code, shareConsent: true });
  await parent('/submissions', { ...target, reps: 5 });

  const other = client();
  await other('/signup', { email: 'o@test.kr', password: 'password1', name: '타인', ageConfirmed: true });
  await other(`${base}/consent`, { trainingDataConsent: false }, 404);
  await other(`${base}/leave-team`, {}, 404);
  await other(`${base}/delete`, { password: 'password1' }, 404);

  assert.equal((await parent(`${base}/consent`, { trainingDataConsent: false })).profile.trainingDataConsent, false);

  await parent(`${base}/leave-team`, {});
  await parent(`${base}/leave-team`, {}, 400);
  assert.equal((await club('/club/teams')).teams[0].players.length, 0);

  await parent(`${base}/delete`, { password: 'wrong-password' }, 400);
  await parent(`${base}/delete`, { password: 'password1' });
  const after = await parent('/me');
  assert.equal(after.profiles.length, 0);
  assert.equal(after.usage.used, 0);
});

scenario('동시 요청에도 한도를 지키고, 이상한 입력은 서버 오류를 내지 않는다', async ({ client }) => {
  const parent = client();
  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  const child = { name: '아이', birthDate: '1990-03-01' };
  const attempt = (path, body) => parent(path, body).then(() => 'ok', () => 'rejected');

  const profiles = await Promise.all([1, 2, 3].map(() => attempt('/profiles', child)));
  assert.equal(profiles.filter((r) => r === 'ok').length, 1);
  const [profile] = (await parent('/me')).profiles;

  const target = { profileId: profile.id, skillId: 'basketball.jump_shot', reps: 5 };
  const subs = await Promise.all(Array.from({ length: 23 }, () => attempt('/submissions', target)));
  assert.equal(subs.filter((r) => r === 'ok').length, 20); // 하루 기록 상한
  assert.equal((await parent(`/profiles/${profile.id}/dashboard`)).submissions.length, 20);

  await parent('/profiles/not-a-uuid/dashboard', undefined, 404);
  await parent('/reviews', { submissionId: { a: 1 } }, 404);
  await parent('/progress', { profileId: "' or 1=1 --", skillId: 'basketball.jump_shot', lessonNo: 1 }, 404);
  await parent('/profiles', { ...child, name: 'a\u0000b' }, 400);
});

scenario('로그인을 여러 번 틀리면 잠시 막고, 동시에 시도해도 넘지 못한다', async ({ client }) => {
  const c = client();
  await c('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  // 401 이면 비밀번호를 확인한 시도, 그 외에는 차단된 시도
  const login = (password) => c('/login', { email: 'p@test.kr', password }, 401).then(() => 401, () => 429);
  const status = async (password, expected, email = 'p@test.kr') => c('/login', { email, password }, expected);

  // 성공하면 실패 횟수가 초기화된다
  for (let i = 0; i < 4; i += 1) await status('wrong-password', 401);
  await status('password1', 200);

  const results = await Promise.all(Array.from({ length: 12 }, () => login('wrong-password')));
  assert.equal(results.filter((r) => r === 401).length, 5);
  await status('password1', 429);
  await status('demo1234', 200, 'club@demo.kr'); // 다른 계정은 영향 없음
});

test('production 에서는 Secure 쿠키를 쓰고, 프록시가 알려 준 IP로 제한한다', async (t) => {
  const { base } = await setup(t, createMemoryStore(), { production: true });
  const login = (ip, password) => fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `1.1.1.1, ${ip}` },
    body: JSON.stringify({ email: 'club@demo.kr', password }),
  });
  const ok = await login('2.2.2.2', 'demo1234');
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Secure;/);
  assert.ok(ok.headers.get('strict-transport-security'));
  for (let i = 0; i < 5; i += 1) assert.equal((await login('2.2.2.2', 'wrong')).status, 401);
  assert.equal((await login('2.2.2.2', 'demo1234')).status, 429);
  assert.equal((await login('3.3.3.3', 'demo1234')).status, 200);
});

test('마이그레이션: 처음 만든 DB도 이어서 올리고, 다시 실행하면 바꾸지 않는다', async () => {
  const store = await openEmbedded();
  assert.deepEqual(await store.migrate(), ['001_init.sql', '002_rate_limits.sql', '003_videos.sql', '004_email.sql', '005_level.sql', '006_career_college.sql']);
  assert.deepEqual(await store.migrate(), []);
  await store.close();
});

test('원격 DB는 인증서를 확인하는 암호화 접속만 한다', () => {
  assert.equal(sslOptions('postgres://u:p@127.0.0.1:5432/db'), false);
  assert.equal(sslOptions('postgresql://u:p@db.example.com:5432/postgres').rejectUnauthorized, true);
  assert.throws(() => sslOptions('postgresql://u:p@db.example.com/postgres?sslmode=disable'));
  assert.throws(() => sslOptions('postgresql://u:secret#@bad host'), (e) => !String(e.stack).includes('secret'));
});

test('관리자가 만든 코치·클럽 계정으로 로그인할 수 있다', async (t) => {
  const store = createMemoryStore();
  const { client } = await setup(t, store);
  const staff = { email: 'Coach@Team.kr', name: '김코치', role: 'coach', sport: 'soccer', password: 'long-password' };
  await createStaff(store, staff);
  const c = client();
  assert.equal((await c('/login', { email: 'coach@team.kr', password: staff.password })).user.sport, 'soccer');
  await c('/coach/reviews');
  await assert.rejects(createStaff(store, staff), /이미 가입/);
  for (const wrong of [{ role: 'member' }, { sport: 'tennis' }, { password: 'short' }, { email: 'x@demo.kr' }]) {
    await assert.rejects(createStaff(store, { ...staff, email: 'new@team.kr', ...wrong }));
  }
});

for (const [kind, open] of Object.entries(STORES)) {
  test(`[${kind}] 관리자가 만든 코치·클럽 계정으로 로그인한다`, async (t) => {
    const store = await open();
    const { client } = await setup(t, store);
    const staff = { email: 'Coach@Club.kr', name: '김코치', password: 'staff-password-1' };
    await assert.rejects(createStaff(store, { ...staff, role: 'member' }));
    await assert.rejects(createStaff(store, { ...staff, role: 'coach', sport: 'golf' }));
    await assert.rejects(createStaff(store, { ...staff, role: 'club', password: 'short' }));
    await assert.rejects(createStaff(store, { ...staff, role: 'club', email: 'x@demo.kr' }));
    await createStaff(store, { ...staff, role: 'coach', sport: 'soccer' });
    await assert.rejects(createStaff(store, { ...staff, role: 'club' })); // 기존 계정은 바꾸지 않는다

    const c = client();
    const { user } = await c('/login', { email: 'coach@club.kr', password: staff.password });
    assert.deepEqual([user.role, user.sport], ['coach', 'soccer']);
    await c('/coach/reviews');
    await c('/club/teams', undefined, 403);
  });
}

scenario('가입, 초대 코드, 비밀번호 확인도 시도 횟수를 제한한다', async ({ base, client }) => {
  const parent = client();
  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  const { profile } = await parent('/profiles', { name: '아이', birthDate: '1990-03-01' });

  const join = { profileId: profile.id, code: 'NOPE00', shareConsent: true };
  for (let i = 0; i < 10; i += 1) await parent('/teams/join', join, 404);
  await parent('/teams/join', join, 429);

  for (const path of ['/account/delete', `/profiles/${profile.id}/delete`]) await parent(path, { password: 'wrong' }, 400);
  for (let i = 0; i < 3; i += 1) await parent('/account/delete', { password: 'wrong' }, 400);
  await parent('/account/delete', { password: 'password1' }, 429);
  assert.ok((await parent('/me')).user);

  // 위에서 1번 가입했으므로 19번 더 가능하다
  for (let i = 0; i < 19; i += 1) await client()('/signup', { email: 'p@test.kr', password: 'password1', name: 'n', ageConfirmed: true }, 409);
  await client()('/signup', { email: 'new@test.kr', password: 'password1', name: 'n', ageConfirmed: true }, 429);

  const { headers } = await fetch(`${base}/`);
  assert.match(headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(headers.get('x-frame-options'), 'DENY');
});

const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(100, 7)]);

for (const [kind, open] of Object.entries(STORES)) {
  test(`[${kind}] 리뷰 영상: 업로드 조건, 접근 권한, 삭제`, async (t) => {
    const store = await open();
    const storage = memoryStorage();
    const { base } = await setup(t, store, { storage });

    const user = async (email, password = 'password1') => {
      let cookie = '';
      const raw = async (path, { body, headers = {}, method = body ? 'POST' : 'GET' } = {}) => {
        const res = await fetch(`${base}/api${path}`, { method, headers: { cookie, ...headers }, body });
        cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
        return res;
      };
      const json = async (path, body) => (await raw(path, { body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })).json();
      if (email) {
        if (email.endsWith('@demo.kr')) await json('/login', { email, password: 'demo1234' });
        else await json('/signup', { email, password, name: 'n', ageConfirmed: true });
      }
      const upload = async (id, { bytes = MP4, type = 'video/mp4', consent = 'yes' } = {}) =>
        (await raw(`/submissions/${id}/video`, { body: bytes, headers: { 'Content-Type': type, 'X-Video-Consent': consent } })).status;
      return { raw, json, upload };
    };

    const parent = await user('p@test.kr');
    const { profile } = await parent.json('/profiles', { name: '아이', birthDate: '1990-03-01' });
    const target = { profileId: profile.id, skillId: 'basketball.jump_shot', reps: 5 };
    const { submission } = await parent.json('/submissions', target);
    const video = `/submissions/${submission.id}/video`;

    assert.equal(await parent.upload(submission.id), 400); // 리뷰 신청 전
    await parent.json('/reviews', { submissionId: submission.id });
    assert.equal(await (await user()).upload(submission.id), 401);
    assert.equal(await (await user('o@test.kr')).upload(submission.id), 404);
    assert.equal(await parent.upload(submission.id, { consent: 'no' }), 400);
    assert.equal(await parent.upload(submission.id, { type: 'text/html' }), 415);
    assert.equal(await parent.upload(submission.id, { bytes: Buffer.from('<script>alert(1)</script>') }), 415);
    assert.equal(storage.files.size, 0);
    assert.equal(await parent.upload(submission.id), 200);
    assert.equal(await parent.upload(submission.id), 409);
    assert.equal(storage.files.size, 1);

    const full = await parent.raw(video);
    assert.equal(full.status, 200);
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), MP4);
    const part = await parent.raw(video, { headers: { Range: 'bytes=4-11' } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), `bytes 4-11/${MP4.length}`);
    assert.equal(await part.text(), 'ftypisom');
    assert.equal((await parent.raw(video, { headers: { Range: 'bytes=9999-' } })).status, 416);

    const status = async (who) => (await who.raw(video)).status;
    assert.equal(await status(await user('coach.basketball@demo.kr')), 200);
    assert.equal(await status(await user('coach.soccer@demo.kr')), 404);
    assert.equal(await status(await user('club@demo.kr')), 404);
    assert.equal(await status(await user('x@test.kr')), 404);
    assert.equal(await status(await user()), 401);

    // 직접 삭제
    assert.deepEqual(await parent.json(`${video}/delete`, {}), { ok: true });
    assert.equal(storage.files.size, 0);
    assert.equal(await status(parent), 404);

    // 프로필을 지우면 파일도 지워진다
    assert.equal(await parent.upload(submission.id), 200);
    await parent.json(`/profiles/${profile.id}/delete`, { password: 'password1' });
    assert.equal(storage.files.size, 0);

    // 계정을 지워도 파일이 남지 않는다
    const again = (await parent.json('/profiles', { name: '다시', birthDate: '1990-03-01' })).profile;
    const second = (await parent.json('/submissions', { profileId: again.id, skillId: 'basketball.jump_shot', reps: 2 })).submission;
    await parent.json('/reviews', { submissionId: second.id });
    assert.equal(await parent.upload(second.id), 200);
    assert.equal(storage.files.size, 1);
    await parent.json('/account/delete', { password: 'password1' });
    assert.equal(storage.files.size, 0);
  });

  test(`[${kind}] 만료된 영상은 정리 대상이다`, async () => {
    const store = await open();
    await store.tx((repo) => repo.createVideo({ submissionId: null, storageKey: 'old', contentType: 'video/mp4', size: 1, expiresAt: '2000-01-01T00:00:00.000Z' }));
    assert.equal((await store.tx((repo) => repo.videosToPurge())).length, 1);
    await store.close();
  });
}

test('Cloud Storage 요청: 토큰을 받아 올리고, 읽고, 지운다', async () => {
  const calls = [];
  const storage = gcsStorage('my-bucket', async (url, options = {}) => {
    calls.push([options.method ?? 'GET', url, options.headers]);
    if (url.includes('metadata')) return Response.json({ access_token: 'T', expires_in: 3600 });
    return new Response('abc', { status: options.method === 'DELETE' ? 404 : 200 });
  });
  await storage.put('k1', Buffer.from('abc'), 'video/mp4');
  assert.equal(String(await storage.get('k1', 0, 2)), 'abc');
  await storage.delete('k1'); // 이미 없어도 성공
  assert.equal(calls.filter(([, url]) => url.includes('metadata')).length, 1);
  assert.match(calls[1][1], /upload\/storage\/v1\/b\/my-bucket\/o\?uploadType=media&name=k1$/);
  assert.equal(calls[1][2].Authorization, 'Bearer T');
  assert.equal(calls[2][2].Range, 'bytes=0-2');
  assert.equal(calls[3][0], 'DELETE');
});

test('변환에 실패하면 원본을 저장하지 않는다', async (t) => {
  const storage = memoryStorage();
  const { base, client } = await setup(t, createMemoryStore(), { storage, convert: async () => { throw new Error('broken'); } });
  const parent = client();
  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', ageConfirmed: true });
  const { profile } = await parent('/profiles', { name: '아이', birthDate: '1990-03-01' });
  const { submission } = await parent('/submissions', { profileId: profile.id, skillId: 'basketball.jump_shot', reps: 1 });
  await parent('/reviews', { submissionId: submission.id });
  const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'p@test.kr', password: 'password1' }) });
  const res = await fetch(`${base}/api/submissions/${submission.id}/video`, {
    method: 'POST', body: MP4,
    headers: { cookie: login.headers.get('set-cookie').split(';')[0], 'Content-Type': 'video/mp4', 'X-Video-Consent': 'yes' },
  });
  assert.equal(res.status, 422);
  assert.equal(storage.files.size, 0);

  // 실패한 업로드도 세어 하루 5번까지만 받는다.
  const statuses = [];
  for (let i = 0; i < 5; i += 1) {
    statuses.push((await fetch(`${base}/api/submissions/${submission.id}/video`, {
      method: 'POST', body: MP4,
      headers: { cookie: login.headers.get('set-cookie').split(';')[0], 'Content-Type': 'video/mp4', 'X-Video-Consent': 'yes' },
    })).status);
  }
  assert.deepEqual(statuses, [422, 422, 422, 422, 429]);
});

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const convert = await createConverter();

test('ffmpeg 변환: H.264 로 줄이고 위치 정보와 소리를 지운다', { skip: !convert && 'ffmpeg 가 없음' }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'formup-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'source.mov');
  // 휴대폰처럼 HEVC 대신 mpeg4, 큰 화면, 소리, 위치 정보가 있는 영상
  execFileSync(ffmpeg, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=1920x1080:rate=60:duration=2',
    '-f', 'lavfi', '-i', 'sine=duration=2', '-metadata', 'location=+37.5665+126.9780/', '-c:v', 'mpeg4', '-c:a', 'aac', source]);
  const original = fs.readFileSync(source);
  assert.ok(original.includes('+37.5665'));

  const result = await convert(original, 'video/quicktime');
  assert.equal(result.contentType, 'video/mp4');
  assert.ok(!result.bytes.includes('+37.5665'));
  const out = path.join(dir, 'out.mp4');
  fs.writeFileSync(out, result.bytes);
  let info = '';
  try { execFileSync(ffmpeg, ['-hide_banner', '-i', out], { stdio: 'pipe' }); } catch (e) { info = String(e.stderr); }
  assert.match(info, /Video: h264.*1280x720.*30 fps/s);
  assert.doesNotMatch(info, /Audio:|location/);

  await assert.rejects(convert(Buffer.from('not a video at all'), 'video/mp4'));
  assert.ok(convertArgs('a', 'b', 'video/mp4').includes('-protocol_whitelist'));
});

test('활동 XP: 하루 120 상한, 7일 연속 보너스, 레벨 기준', async () => {
  const { levelOf, xpFor } = await import('../lib/level.js');
  assert.deepEqual([2, 3, 4].map(xpFor), [120, 260, 420]); // 100 + 레벨 × 20 씩 늘어난다
  const skills = SKILLS.filter((k) => k.sport === 'soccer');
  const profile = { sport: 'soccer', career: 'none', years: 0 };
  const today = Date.now();
  const day = (n) => new Date(today - n * 864e5 + 9 * 3600e3).toISOString().slice(0, 10);
  const sub = (d) => ({ skillId: 'soccer.inside_pass', day: d });
  // 하루에 10번 찍어도 120 XP까지
  assert.equal(levelOf(profile, Array.from({ length: 10 }, () => sub(day(0))), [], skills).xp, 120);
  // 7일 연속이면 연습 7번(140) + 보너스 50
  const week = levelOf(profile, [0, 1, 2, 3, 4, 5, 6].map((n) => sub(day(n))), [], skills);
  assert.equal(week.xp, 190);
  assert.equal(week.week.streakXp, 50);
  // 하루 건너뛰면 연속이 끊긴다
  assert.equal(levelOf(profile, [0, 1, 2, 3, 4, 5, 7].map((n) => sub(day(n))), [], skills).xp, 140);
});
