// 메모리 저장소. 공개 데모(브라우저)와 빠른 테스트에서 쓴다.
// 메서드 모양은 lib/store-pg.js 와 같아야 한다.
import { newId } from './crypto.js';
import { kstDay } from './time.js';

const empty = () => ({
  users: [], sessions: [], profiles: [], consents: [], progress: [], usage: [],
  submissions: [], reviews: [], teams: [], assignments: [], limits: [], videos: [], tokens: [],
});

const copy = (v) => (v === undefined ? null : structuredClone(v));
const now = () => new Date().toISOString();

function repository(db) {
  const find = (table, test) => db[table].find(test);
  const remove = (table, test) => { db[table] = db[table].filter((row) => !test(row)); };
  const add = (table, row) => { db[table].push(row); return copy(row); };

  const removeProfile = (id) => {
    const subs = new Set(db.submissions.filter((s) => s.profileId === id).map((s) => s.id));
    remove('reviews', (r) => subs.has(r.submissionId));
    db.videos.filter((v) => subs.has(v.submissionId)).forEach((v) => { v.submissionId = null; });
    remove('submissions', (s) => s.profileId === id);
    remove('progress', (p) => p.profileId === id);
    remove('consents', (c) => c.profileId === id);
    remove('profiles', (p) => p.id === id);
  };
  const removeUser = (id) => {
    db.profiles.filter((p) => p.userId === id).forEach((p) => removeProfile(p.id));
    const teams = new Set(db.teams.filter((t) => t.ownerId === id).map((t) => t.id));
    db.profiles.filter((p) => teams.has(p.teamId)).forEach((p) => { p.teamId = null; });
    remove('assignments', (a) => teams.has(a.teamId));
    remove('teams', (t) => teams.has(t.id));
    remove('sessions', (s) => s.userId === id);
    remove('tokens', (t) => t.userId === id);
    remove('usage', (u) => u.userId === id);
    remove('users', (u) => u.id === id);
  };
  const liveVideo = (submissionId) => find('videos', (v) => v.submissionId === submissionId && Date.parse(v.expiresAt) > Date.now());
  const withReview = (s) => {
    const video = liveVideo(s.id);
    return {
      ...s,
      review: find('reviews', (r) => r.submissionId === s.id) ?? null,
      video: video ? { size: video.size, expiresAt: video.expiresAt } : null,
    };
  };

  return {
    // 계정
    async userByEmail(email) { return copy(find('users', (u) => u.email === email)); },
    async userById(id) { return copy(find('users', (u) => u.id === id)); },
    async createUser(user) {
      if (find('users', (u) => u.email === user.email)) return null;
      return add('users', { id: newId(), plan: 'free', billing: 'monthly', sport: null, ...user });
    },
    async updatePlan(id, plan, billing) { Object.assign(find('users', (u) => u.id === id), { plan, billing }); },
    async updatePassword(id, password) { find('users', (u) => u.id === id).password = password; },
    async deleteSessions(userId) { remove('sessions', (s) => s.userId === userId); },
    async deleteUser(id) { removeUser(id); },
    async deleteDemoUsers() { db.users.filter((u) => u.email.endsWith('@demo.kr')).forEach((u) => removeUser(u.id)); },

    // 이메일 인증·재설정
    async markEmailVerified(id) { find('users', (u) => u.id === id).emailVerified = true; },
    async createEmailToken(userId, kind, token, expires) {
      remove('tokens', (t) => t.expires <= Date.now() || (t.userId === userId && t.kind === kind));
      add('tokens', { token, userId, kind, expires });
    },
    async takeEmailToken(token, kind) {
      const row = find('tokens', (t) => t.token === token && t.kind === kind && t.expires > Date.now());
      if (!row) return null;
      remove('tokens', (t) => t === row);
      return row.userId;
    },
    async deleteEmailTokens(userId) { remove('tokens', (t) => t.userId === userId); },

    // 세션
    async createSession(token, userId, expires) {
      remove('sessions', (s) => s.expires <= Date.now());
      add('sessions', { token, userId, expires });
    },
    async deleteSession(token) { remove('sessions', (s) => s.token === token); },
    async userBySession(token) {
      const session = find('sessions', (s) => s.token === token && s.expires > Date.now());
      return session ? this.userById(session.userId) : null;
    },

    // 시도 제한
    async hitLimit(key, windowMs) {
      remove('limits', (l) => l.resetAt <= Date.now());
      let row = find('limits', (l) => l.key === key);
      if (!row) db.limits.push(row = { key, attempts: 0, resetAt: Date.now() + windowMs });
      row.attempts += 1;
      return row.attempts;
    },
    async releaseLimit(key) { const row = find('limits', (l) => l.key === key); if (row && row.attempts > 0) row.attempts -= 1; },
    async clearLimit(key) { remove('limits', (l) => l.key === key); },

    // 월 사용량
    async usage(userId, month) { return find('usage', (u) => u.userId === userId && u.month === month)?.analyses ?? 0; },
    async consumeUsage(userId, month, limit) {
      let row = find('usage', (u) => u.userId === userId && u.month === month);
      if (!row) db.usage.push(row = { userId, month, analyses: 0 });
      if (row.analyses >= limit) return false;
      row.analyses += 1;
      return true;
    },

    // 학습자 프로필
    async profilesByUser(userId) { return copy(db.profiles.filter((p) => p.userId === userId)); },
    async profilesByTeam(teamId) { return copy(db.profiles.filter((p) => p.teamId === teamId)); },
    async profileById(id) { return copy(find('profiles', (p) => p.id === id)); },
    async createProfile(profile) { return add('profiles', { id: newId(), teamId: null, ...profile }); },
    async updateProfile(id, patch) { Object.assign(find('profiles', (p) => p.id === id), patch); },
    async updateLevel(id, level) { Object.assign(find('profiles', (p) => p.id === id), level); },
    async deleteProfile(id) { removeProfile(id); },
    async addConsent(profileId, kind, granted, teamId = null) { add('consents', { profileId, kind, granted, teamId, createdAt: now() }); },

    // 진도
    async progressByProfile(profileId) { return copy(db.progress.filter((p) => p.profileId === profileId)); },
    async addProgress(profileId, skillId, lessonNo) {
      if (find('progress', (p) => p.profileId === profileId && p.skillId === skillId && p.lessonNo === lessonNo)) return;
      add('progress', { profileId, skillId, lessonNo, day: kstDay() });
    },

    // 연습 기록과 리뷰
    async createSubmission(submission) {
      return withReview(add('submissions', { id: newId(), day: kstDay(), createdAt: now(), ...submission }));
    },
    async submissionsByProfile(profileId) { return copy(db.submissions.filter((s) => s.profileId === profileId).map(withReview)); },
    async deleteSubmission(id) {
      remove('reviews', (r) => r.submissionId === id);
      db.videos.filter((v) => v.submissionId === id).forEach((v) => { v.submissionId = null; });
      remove('submissions', (s) => s.id === id);
    },
    async submissionById(id) { return copy(find('submissions', (s) => s.id === id)); },
    async createReview(submissionId, price, dueAt) {
      if (find('reviews', (r) => r.submissionId === submissionId)) return null;
      return add('reviews', { id: newId(), submissionId, price, requestedAt: now(), dueAt, comment: null, coachName: null, payout: null });
    },
    async reviewById(id) { return copy(find('reviews', (r) => r.id === id)); },
    async answerReview(id, { coachId, coachName, comment, payout }) {
      const review = find('reviews', (r) => r.id === id);
      Object.assign(review, { coachId, coachName, comment, payout });
      return copy(review);
    },
    async reviewsBySport(sport) {
      return copy(db.reviews.map((r) => {
        const s = find('submissions', (x) => x.id === r.submissionId);
        const p = find('profiles', (x) => x.id === s.profileId);
        return { ...r, skillId: s.skillId, reps: s.reps, memo: s.memo, birthDate: p.birthDate, hasVideo: Boolean(liveVideo(s.id)) };
      }).filter((r) => r.skillId.startsWith(`${sport}.`)));
    },

    // 영상
    async reviewBySubmission(submissionId) { return copy(find('reviews', (r) => r.submissionId === submissionId)); },
    async videoBySubmission(submissionId) { return copy(find('videos', (v) => v.submissionId === submissionId)); },
    async createVideo(video) {
      if (find('videos', (v) => v.submissionId === video.submissionId)) return null;
      return add('videos', { id: newId(), ...video });
    },
    async detachVideo(id) { find('videos', (v) => v.id === id).submissionId = null; },
    async videosToPurge() { return copy(db.videos.filter((v) => !v.submissionId || Date.parse(v.expiresAt) <= Date.now())); },
    async deleteVideo(id) { remove('videos', (v) => v.id === id); },

    // 클럽
    async createTeam(team) { return add('teams', { id: newId(), ...team }); },
    async teamById(id) { return copy(find('teams', (t) => t.id === id)); },
    async teamByCode(code) { return copy(find('teams', (t) => t.code === code)); },
    async teamsByOwner(ownerId) { return copy(db.teams.filter((t) => t.ownerId === ownerId)); },
    async assignmentsByTeam(teamId) { return copy(db.assignments.filter((a) => a.teamId === teamId)); },
    async createAssignment(teamId, skillId) { return add('assignments', { id: newId(), teamId, skillId, createdAt: now() }); },
  };
}

// initial 은 저장해 둔 데이터, persist 는 변경 후 저장 함수.
export function createMemoryStore(initial = {}, persist = () => {}) {
  let db = { ...empty(), ...structuredClone(initial) };
  let queue = Promise.resolve();

  return {
    // 한 번에 하나씩 실행하고, 실패하면 변경을 되돌린다.
    tx(work) {
      const run = queue.then(async () => {
        const before = structuredClone(db);
        try {
          const result = await work(repository(db));
          persist(db);
          return result;
        } catch (err) {
          db = before;
          throw err;
        }
      });
      queue = run.catch(() => {});
      return run;
    },
    async close() {},
  };
}
