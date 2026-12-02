// GitHub Pages 데모용 저장소. lib/store.js 대신 쓰며 데이터는 이 브라우저에만 남는다.
// 보안 기능이 아니다. 실제 비밀번호나 개인정보를 넣지 않는다.
const KEY = 'formup-demo-db';

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('');

// 평문 저장만 피하는 단순 해시
export function hashPassword(password) {
  let h = 2166136261;
  for (const ch of password) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return (h >>> 0).toString(16);
}
export const checkPassword = (password, stored) => hashPassword(password) === stored;

export function openStore() {
  const data = {
    users: [], sessions: [], profiles: [], progress: [],
    submissions: [], reviews: [], teams: [], assignments: [],
    ...JSON.parse(localStorage.getItem(KEY) ?? '{}'),
  };
  return { data, save: () => localStorage.setItem(KEY, JSON.stringify(data)) };
}

export function seedDemo(store) {
  const add = (email, name, role, sport) => {
    if (store.data.users.some((u) => u.email === email)) return;
    store.data.users.push({ id: newId(), email, name, role, sport, password: hashPassword('demo1234'), plan: 'free', billing: 'monthly' });
  };
  add('coach.soccer@demo.kr', '축구 코치(데모)', 'coach', 'soccer');
  add('coach.baseball@demo.kr', '야구 코치(데모)', 'coach', 'baseball');
  add('coach.basketball@demo.kr', '농구 코치(데모)', 'coach', 'basketball');
  add('club@demo.kr', '클럽 코치(데모)', 'club');
  store.save();
}
