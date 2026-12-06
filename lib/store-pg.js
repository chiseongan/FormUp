// PostgreSQL 저장소. 메서드 모양은 lib/store-memory.js 와 같아야 한다.
// 스키마: db/migrations/
import fs from 'node:fs';
import { hashToken } from './crypto.js';
import { kstDay } from './time.js';

const MIGRATIONS = new URL('../db/migrations/', import.meta.url);

// uuid 가 아닌 값이 들어오면 DB 오류 대신 "없음"으로 처리한다.
const isId = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const iso = (v) => (v ? new Date(v).toISOString() : null);

const toUser = (r) => r && ({
  id: r.id, email: r.email, password: r.password_hash, name: r.name, role: r.role,
  sport: r.coach_sport, plan: r.plan, billing: r.billing, emailVerified: Boolean(r.email_verified_at),
});

const PROFILE = 'id, user_id, team_id, name, birth_date::text as birth_date, guardian_consent_at, training_data_consent, main_sport, career, career_years';
const toProfile = (r) => r && ({
  id: r.id, userId: r.user_id, teamId: r.team_id, name: r.name, birthDate: r.birth_date,
  guardianConsentAt: iso(r.guardian_consent_at), trainingDataConsent: r.training_data_consent,
  sport: r.main_sport, career: r.career, years: r.career_years,
});

const REVIEW = 'select r.*, u.name as coach_name from coach_reviews r left join users u on u.id = r.coach_id';
const toReview = (r) => r && ({
  id: r.id, submissionId: r.submission_id, price: r.price, requestedAt: iso(r.requested_at),
  dueAt: iso(r.due_at), comment: r.comment, coachName: r.coach_name ?? null, payout: r.payout,
});

const toSubmission = (r) => r && ({
  id: r.id, profileId: r.profile_id, skillId: r.skill_id, reps: r.reps, memo: r.memo,
  day: kstDay(new Date(r.created_at)), createdAt: iso(r.created_at), analysis: r.analysis,
});

const toTeam = (r) => r && ({ id: r.id, ownerId: r.owner_id, name: r.name, code: r.code });
const toAssignment = (r) => ({ id: r.id, teamId: r.team_id, skillId: r.skill_id, createdAt: iso(r.created_at) });

const toVideo = (r) => r && ({
  id: r.id, submissionId: r.submission_id, storageKey: r.storage_key, contentType: r.content_type,
  size: r.size, expiresAt: iso(r.expires_at),
});
// 화면에 보낼 영상 정보 (저장 위치는 내보내지 않는다)
const videoInfo = (r) => (r ? { size: r.size, expiresAt: iso(r.expires_at) } : null);

const forUpdate = (lock) => (lock ? ' for update' : '');

function repository(query) {
  const one = async (sql, params) => (await query(sql, params))[0] ?? null;
  const byId = async (sql, id, map) => (isId(id) ? map(await one(sql, [id])) : null);

  return {
    async userByEmail(email) { return toUser(await one('select * from users where email = $1', [email])); },
    async userById(id, { lock } = {}) { return byId(`select * from users where id = $1${forUpdate(lock)}`, id, toUser); },
    async createUser({ email, password, name, role, sport = null }) {
      return toUser(await one(
        `insert into users (email, password_hash, name, role, coach_sport) values ($1, $2, $3, $4, $5)
         on conflict (email) do nothing returning *`,
        [email, password, name, role, sport],
      ));
    },
    async updatePlan(id, plan, billing) { await query('update users set plan = $2, billing = $3 where id = $1', [id, plan, billing]); },
    async updatePassword(id, password) { await query('update users set password_hash = $2 where id = $1', [id, password]); },
    async deleteSessions(userId) { await query('delete from sessions where user_id = $1', [userId]); },
    async deleteUser(id) { await query('delete from users where id = $1', [id]); },
    async deleteDemoUsers() { await query("delete from users where email like '%@demo.kr'"); },

    async markEmailVerified(id) { await query('update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1', [id]); },

    // 이메일 링크의 토큰. 계정·종류마다 하나만 남는다.
    async createEmailToken(userId, kind, token, expires) {
      await query('delete from email_tokens where expires_at <= now()');
      await query(
        `insert into email_tokens (token_hash, user_id, kind, expires_at) values ($1, $2, $3, $4)
         on conflict (user_id, kind) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at`,
        [hashToken(token), userId, kind, new Date(expires).toISOString()],
      );
    },
    // 한 번만 쓸 수 있다. 맞으면 지우고 계정 id 를 돌려준다.
    async takeEmailToken(token, kind) {
      const row = await one('delete from email_tokens where token_hash = $1 and kind = $2 and expires_at > now() returning user_id', [hashToken(token), kind]);
      return row?.user_id ?? null;
    },
    async deleteEmailTokens(userId) { await query('delete from email_tokens where user_id = $1', [userId]); },

    async createSession(token, userId, expires) {
      await query('delete from sessions where expires_at <= now()');
      await query('insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)', [hashToken(token), userId, new Date(expires).toISOString()]);
    },
    async deleteSession(token) { if (token) await query('delete from sessions where token_hash = $1', [hashToken(token)]); },
    async userBySession(token) {
      if (!token) return null;
      return toUser(await one(
        'select u.* from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()',
        [hashToken(token)],
      ));
    },

    // 시도 횟수를 늘리고 현재 값을 돌려준다. 같은 key 의 동시 요청은 행 잠금으로 순서대로 처리된다.
    async hitLimit(key, windowMs) {
      await query('delete from rate_limits where reset_at <= now()');
      const row = await one(
        `insert into rate_limits as r (key, attempts, reset_at) values ($1, 1, $2)
         on conflict (key) do update set attempts = r.attempts + 1 returning attempts`,
        [hashToken(key), new Date(Date.now() + windowMs).toISOString()],
      );
      return row.attempts;
    },
    async releaseLimit(key) { await query('update rate_limits set attempts = greatest(attempts - 1, 0) where key = $1', [hashToken(key)]); },
    async clearLimit(key) { await query('delete from rate_limits where key = $1', [hashToken(key)]); },

    async usage(userId, month) {
      return (await one('select analyses from monthly_usage where user_id = $1 and month = $2', [userId, month]))?.analyses ?? 0;
    },
    // 한도 확인과 증가를 한 문장으로 처리해 동시 요청에도 한도를 넘지 않는다.
    async consumeUsage(userId, month, limit) {
      await query('insert into monthly_usage (user_id, month) values ($1, $2) on conflict do nothing', [userId, month]);
      return Boolean(await one(
        'update monthly_usage set analyses = analyses + 1 where user_id = $1 and month = $2 and analyses < $3 returning analyses',
        [userId, month, limit],
      ));
    },

    async profilesByUser(userId) {
      return (await query(`select ${PROFILE} from profiles where user_id = $1 order by created_at, id`, [userId])).map(toProfile);
    },
    async profilesByTeam(teamId) {
      return (await query(`select ${PROFILE} from profiles where team_id = $1 order by created_at, id`, [teamId])).map(toProfile);
    },
    async profileById(id, { lock } = {}) { return byId(`select ${PROFILE} from profiles where id = $1${forUpdate(lock)}`, id, toProfile); },
    async createProfile(p) {
      return toProfile(await one(
        `insert into profiles (user_id, name, birth_date, guardian_consent_at, training_data_consent, main_sport, career, career_years)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${PROFILE}`,
        [p.userId, p.name, p.birthDate, p.guardianConsentAt, p.trainingDataConsent, p.sport ?? null, p.career ?? null, p.years ?? null],
      ));
    },
    async updateProfile(id, patch) {
      if ('teamId' in patch) await query('update profiles set team_id = $2 where id = $1', [id, patch.teamId]);
      if ('trainingDataConsent' in patch) await query('update profiles set training_data_consent = $2 where id = $1', [id, patch.trainingDataConsent]);
    },
    async updateLevel(id, { sport, career, years }) {
      await query('update profiles set main_sport = $2, career = $3, career_years = $4 where id = $1', [id, sport, career, years]);
    },
    async deleteProfile(id) { await query('delete from profiles where id = $1', [id]); },
    async addConsent(profileId, kind, granted, teamId = null) {
      await query('insert into consent_events (profile_id, kind, granted, team_id) values ($1, $2, $3, $4)', [profileId, kind, granted, teamId]);
    },

    async progressByProfile(profileId) {
      const rows = await query('select * from lesson_progress where profile_id = $1 order by completed_at, lesson_no', [profileId]);
      return rows.map((r) => ({ profileId: r.profile_id, skillId: r.skill_id, lessonNo: r.lesson_no, day: kstDay(new Date(r.completed_at)) }));
    },
    async addProgress(profileId, skillId, lessonNo) {
      await query('insert into lesson_progress (profile_id, skill_id, lesson_no) values ($1, $2, $3) on conflict do nothing', [profileId, skillId, lessonNo]);
    },

    async createSubmission(s) {
      const row = await one(
        `insert into submissions (profile_id, skill_id, reps, memo, age_group, status, analysis)
         values ($1, $2, $3, $4, $5, $6, $7) returning *`,
        [s.profileId, s.skillId, s.reps, s.memo, s.ageGroup, s.analysis.status, JSON.stringify(s.analysis)],
      );
      return { ...toSubmission(row), review: null, video: null };
    },
    async submissionsByProfile(profileId) {
      const subs = await query('select * from submissions where profile_id = $1 order by created_at, id', [profileId]);
      const reviews = await query(`${REVIEW} join submissions s on s.id = r.submission_id where s.profile_id = $1`, [profileId]);
      const videos = await query(
        'select v.* from videos v join submissions s on s.id = v.submission_id where s.profile_id = $1 and v.expires_at > now()',
        [profileId],
      );
      return subs.map((s) => ({
        ...toSubmission(s),
        review: toReview(reviews.find((r) => r.submission_id === s.id)) ?? null,
        video: videoInfo(videos.find((v) => v.submission_id === s.id)),
      }));
    },
    async deleteSubmission(id) { await query('delete from submissions where id = $1', [id]); },
    async submissionById(id) { return byId('select * from submissions where id = $1', id, toSubmission); },
    async createReview(submissionId, price, dueAt) {
      return toReview(await one(
        'insert into coach_reviews (submission_id, price, due_at) values ($1, $2, $3) on conflict (submission_id) do nothing returning *',
        [submissionId, price, dueAt],
      ));
    },
    async reviewById(id, { lock } = {}) { return byId(`${REVIEW} where r.id = $1${lock ? ' for update of r' : ''}`, id, toReview); },
    async answerReview(id, { coachId, comment, payout }) {
      await query('update coach_reviews set coach_id = $2, comment = $3, payout = $4, answered_at = now() where id = $1', [id, coachId, comment, payout]);
      return this.reviewById(id);
    },
    async reviewsBySport(sport) {
      const rows = await query(
        `select r.*, u.name as coach_name, s.skill_id, s.reps, s.memo, p.birth_date::text as birth_date,
           exists (select 1 from videos v where v.submission_id = s.id and v.expires_at > now()) as has_video
         from coach_reviews r
         join submissions s on s.id = r.submission_id
         join profiles p on p.id = s.profile_id
         left join users u on u.id = r.coach_id
         where split_part(s.skill_id, '.', 1) = $1
         order by r.requested_at, r.id`,
        [sport],
      );
      return rows.map((r) => ({ ...toReview(r), skillId: r.skill_id, reps: r.reps, memo: r.memo, birthDate: r.birth_date, hasVideo: r.has_video }));
    },

    async reviewBySubmission(submissionId) {
      return isId(submissionId) ? toReview(await one(`${REVIEW} where r.submission_id = $1`, [submissionId])) : null;
    },
    async videoBySubmission(submissionId) { return byId('select * from videos where submission_id = $1', submissionId, toVideo); },
    async createVideo(v) {
      return toVideo(await one(
        `insert into videos (submission_id, storage_key, content_type, size, expires_at) values ($1, $2, $3, $4, $5)
         on conflict (submission_id) do nothing returning *`,
        [v.submissionId, v.storageKey, v.contentType, v.size, v.expiresAt],
      ));
    },
    async detachVideo(id) { await query('update videos set submission_id = null where id = $1', [id]); },
    async videosToPurge() {
      return (await query('select * from videos where submission_id is null or expires_at <= now() limit 100')).map(toVideo);
    },
    async deleteVideo(id) { await query('delete from videos where id = $1', [id]); },

    async createTeam({ ownerId, name, code }) {
      return toTeam(await one('insert into teams (owner_id, name, code) values ($1, $2, $3) returning *', [ownerId, name, code]));
    },
    async teamById(id, { lock } = {}) { return byId(`select * from teams where id = $1${forUpdate(lock)}`, id, toTeam); },
    async teamByCode(code, { lock } = {}) { return toTeam(await one(`select * from teams where code = $1${forUpdate(lock)}`, [code])); },
    async teamsByOwner(ownerId) { return (await query('select * from teams where owner_id = $1 order by created_at, id', [ownerId])).map(toTeam); },
    async assignmentsByTeam(teamId) { return (await query('select * from assignments where team_id = $1 order by created_at, id', [teamId])).map(toAssignment); },
    async createAssignment(teamId, skillId) {
      return toAssignment(await one('insert into assignments (team_id, skill_id) values ($1, $2) returning *', [teamId, skillId]));
    },
  };
}

// driver: { transaction(work(query)), exec(sql), close() }
// exec 는 여러 문장을 한 연결에서 실행하고, 실패하면 되돌린다.
function createStore(driver) {
  const query = (sql, params) => driver.transaction((q) => q(sql, params));

  // 아직 적용하지 않은 마이그레이션 파일 이름
  async function pending() {
    const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
    const [has] = await query(`select to_regclass('public.schema_migrations') is not null as log,
      to_regclass('public.users') is not null as users`);
    // 마이그레이션 기록이 생기기 전에 만든 DB는 첫 파일이 적용된 상태다.
    const done = has.log ? (await query('select name from schema_migrations')).map((r) => r.name)
      : has.users ? ['001_init.sql'] : [];
    return files.filter((f) => !done.includes(f));
  }

  return {
    tx: (work) => driver.transaction((q) => work(repository(q))),
    pending,
    async migrate() {
      const todo = await pending();
      const [{ log, users }] = await query(`select to_regclass('public.schema_migrations') is not null as log,
        to_regclass('public.users') is not null as users`);
      if (!log) {
        await driver.exec(`create table schema_migrations (name text primary key, applied_at timestamptz not null default now());
          alter table schema_migrations enable row level security;
          ${users ? "insert into schema_migrations (name) values ('001_init.sql');" : ''}`);
      }
      for (const name of todo) {
        const sql = fs.readFileSync(new URL(name, MIGRATIONS), 'utf8');
        await driver.exec(`${sql}\ninsert into schema_migrations (name) values ('${name}');`);
      }
      return todo;
    },
    close: () => driver.close(),
  };
}

// 내 컴퓨터가 아닌 DB에는 항상 암호화해 접속하고 서버 인증서를 확인한다.
// db/ca.crt 가 있으면 그 인증기관을 신뢰한다(Supabase 처럼 자체 인증기관을 쓰는 곳). 인증서는 공개 정보다.
export function sslOptions(connectionString, caFile = new URL('../db/ca.crt', import.meta.url)) {
  // 원래 오류에는 입력값(비밀번호 포함)이 찍히므로 새 메시지로 바꾼다.
  const url = URL.canParse(connectionString) ? new URL(connectionString) : null;
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL 이 접속 문자열이 아닙니다. postgresql:// 로 시작하는 한 줄을 넣어 주세요.');
  }
  // 접속 문자열의 ssl 설정은 아래 설정을 덮어써 검증이 꺼질 수 있으므로 받지 않는다.
  if ([...url.searchParams.keys()].some((k) => k.startsWith('ssl'))) {
    throw new Error('접속 문자열에서 ssl 설정(?sslmode=... 등)을 지워 주세요.');
  }
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return false;
  return { rejectUnauthorized: true, ...(fs.existsSync(caFile) && { ca: fs.readFileSync(caFile, 'utf8') }) };
}

// 실제 PostgreSQL 서버 (운영)
export async function openPostgres(connectionString) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString, max: 10, ssl: sslOptions(connectionString) });
  pool.on('error', (err) => console.error('DB 연결 오류:', err.message));
  return createStore({
    async transaction(work) {
      const client = await pool.connect();
      let broken;
      try {
        await client.query('begin');
        const result = await work(async (sql, params) => (await client.query(sql, params)).rows);
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch((e) => { broken = e; });
        throw err;
      } finally {
        client.release(broken);
      }
    },
    async exec(sql) {
      const client = await pool.connect();
      try {
        await client.query(`begin;\n${sql}\ncommit;`);
      } catch (err) {
        await client.query('rollback');
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  });
}

// 설치 없이 쓰는 내장 PostgreSQL (개발·테스트). dir 이 없으면 메모리에만 둔다.
export async function openEmbedded(dir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return createStore({
    transaction: (work) => db.transaction((tx) => work(async (sql, params) => (await tx.query(sql, params)).rows)),
    async exec(sql) {
      try {
        await db.exec(`begin;\n${sql}\ncommit;`);
      } catch (err) {
        await db.exec('rollback');
        throw err;
      }
    },
    close: () => db.close(),
  });
}
