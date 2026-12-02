// JSON 파일 저장소. 실서비스 전에 DB로 교체한다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const empty = () => ({
  users: [], sessions: [], profiles: [], progress: [],
  submissions: [], reviews: [], teams: [], assignments: [],
});

export const newId = () => crypto.randomBytes(9).toString('base64url');

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
}

export function checkPassword(password, stored) {
  const [salt] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hashPassword(password, salt)), Buffer.from(stored));
}

// file 이 null 이면 메모리에만 보관한다(테스트용).
export function openStore(file) {
  let data = empty();
  if (file && fs.existsSync(file)) data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };

  const save = () => {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  };
  return { data, save };
}

export function removeDemo(store) {
  const ids = new Set(store.data.users.filter((u) => u.email.endsWith('@demo.kr')).map((u) => u.id));
  store.data.users = store.data.users.filter((u) => !ids.has(u.id));
  store.data.sessions = store.data.sessions.filter((s) => !ids.has(s.userId));
  store.save();
}

// 데모용 코치·클럽 계정. 공개 가입으로는 만들 수 없는 역할이다.
export function seedDemo(store) {
  const add = (email, name, role, extra = {}) => {
    if (store.data.users.some((u) => u.email === email)) return;
    store.data.users.push({
      id: newId(), email, name, role, password: hashPassword('demo1234'),
      plan: 'free', billing: 'monthly', ...extra,
    });
  };
  add('coach.soccer@demo.kr', '축구 코치(데모)', 'coach', { sport: 'soccer' });
  add('coach.baseball@demo.kr', '야구 코치(데모)', 'coach', { sport: 'baseball' });
  add('coach.basketball@demo.kr', '농구 코치(데모)', 'coach', { sport: 'basketball' });
  add('club@demo.kr', '클럽 코치(데모)', 'club');
  store.save();
}
