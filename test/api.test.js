import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.js';
import { openStore, seedDemo } from '../lib/store.js';
import { SKILLS } from '../lib/catalog.js';

async function setup(t) {
  const store = openStore(null);
  seedDemo(store);
  const server = createServer(store).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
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

test('계획서의 MVP 범위: 15개 기술, AI 분석 9개', () => {
  assert.equal(SKILLS.length, 15);
  assert.equal(SKILLS.filter((s) => s.ai).length, 9);
});

test('가입 → 동의 → 학습 → 기록 → 코치 리뷰 → 클럽', async (t) => {
  const { base, client } = await setup(t);
  const parent = client();

  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '학부모', adult: true, role: 'coach' });
  assert.equal((await parent('/me')).user.role, 'member');
  await parent('/coach/reviews', undefined, 403);

  const child = { name: '자녀', birthDate: '2016-03-01' };
  await parent('/profiles', child, 400); // 법정대리인 동의 없음
  const { profile } = await parent('/profiles', { ...child, guardianConsent: true });
  await parent('/profiles', { ...child, guardianConsent: true }, 403); // 무료는 1개

  const target = { profileId: profile.id, skillId: 'basketball.jump_shot' };
  await parent('/progress', { ...target, lessonNo: 1 });
  await parent('/progress', { ...target, lessonNo: 2 }, 403);

  const { submission } = await parent('/submissions', { ...target, reps: 5 });
  assert.equal(submission.analysis.status, 'not_implemented');
  assert.ok(submission.analysis.checkpoints.every((c) => c.score === null));
  await parent('/submissions', { ...target, reps: 5 });
  await parent('/submissions', { ...target, reps: 5 }, 403); // 무료 월 2회
  await parent('/subscription', { plan: 'basic' });
  await parent('/submissions', { ...target, reps: 5 });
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
  assert.equal((await club('/club/teams')).teams[0].players[0].practices, 3);

  // 다른 계정은 남의 프로필을 볼 수 없다
  const other = client();
  await other('/signup', { email: 'o@test.kr', password: 'password1', name: '타인', adult: true });
  await other(`/profiles/${profile.id}/dashboard`, undefined, 404);

  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/lib/store.js`)).status, 404);

  // 설치형 웹앱에 필요한 파일
  const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json();
  for (const file of ['/sw.js', ...manifest.icons.map((i) => i.src)]) {
    assert.equal((await fetch(new URL(file, `${base}/`))).status, 200, file);
  }
});

test('계정 삭제는 본인 데이터만 모두 지운다', async (t) => {
  const { client } = await setup(t);
  const join = async (email) => {
    const c = client();
    await c('/signup', { email, password: 'password1', name: '보호자', adult: true });
    const { profile } = await c('/profiles', { name: '아이', birthDate: '2016-03-01', guardianConsent: true });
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
  await gone('/signup', { email: 'gone@test.kr', password: 'password1', name: '보호자', adult: true });
  assert.equal((await gone('/me')).profiles.length, 0);
});

test('동의 철회, 클럽 탈퇴, 프로필 삭제', async (t) => {
  const { client } = await setup(t);
  const club = client();
  await club('/login', { email: 'club@demo.kr', password: 'demo1234' });
  const { team } = await club('/club/teams', { name: '테스트 FC' });

  const parent = client();
  await parent('/signup', { email: 'p@test.kr', password: 'password1', name: '보호자', adult: true });
  const child = { name: '아이', birthDate: '2016-03-01', guardianConsent: true, trainingDataConsent: true };
  const { profile } = await parent('/profiles', child);
  const base = `/profiles/${profile.id}`;
  const target = { profileId: profile.id, skillId: 'basketball.jump_shot' };
  await parent('/teams/join', { profileId: profile.id, code: team.code, shareConsent: true });
  await parent('/submissions', { ...target, reps: 5 });

  const other = client();
  await other('/signup', { email: 'o@test.kr', password: 'password1', name: '타인', adult: true });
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
  assert.equal(after.usage.used, 1); // 지웠다 다시 만들어도 한도는 유지
});
