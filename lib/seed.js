// 데모용 코치·클럽 계정. 공개 가입으로는 만들 수 없는 역할이다.
import { hashPassword } from './crypto.js';

const DEMO = [
  ['coach.soccer@demo.kr', '축구 코치(데모)', 'coach', 'soccer'],
  ['coach.baseball@demo.kr', '야구 코치(데모)', 'coach', 'baseball'],
  ['coach.basketball@demo.kr', '농구 코치(데모)', 'coach', 'basketball'],
  ['club@demo.kr', '클럽 코치(데모)', 'club', null],
];

export const seedDemo = (store) => store.tx(async (repo) => {
  for (const [email, name, role, sport] of DEMO) {
    if (!await repo.userByEmail(email)) await repo.createUser({ email, name, role, sport, password: hashPassword('demo1234') });
  }
});

export const removeDemo = (store) => store.tx((repo) => repo.deleteDemoUsers());
