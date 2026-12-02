// 코치·클럽 계정 생성. 공개 API에는 연결하지 않고 DB 접속 권한이 있는 관리자만 쓴다.
import { hashPassword } from './crypto.js';
import { SPORTS } from './catalog.js';

export const MIN_STAFF_PASSWORD = 12;

export async function createStaff(store, { role, sport, email, name, password }) {
  const fail = (message) => { throw new Error(message); };
  if (!['coach', 'club'].includes(role)) fail('역할은 coach 또는 club 이어야 합니다.');
  if (role === 'coach' && !SPORTS.some((s) => s.id === sport)) fail(`종목은 ${SPORTS.map((s) => s.id).join(', ')} 중 하나여야 합니다.`);
  const address = String(email).trim().toLowerCase();
  if (address.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) fail('이메일 형식이 올바르지 않습니다.');
  // @demo.kr 계정은 서버가 시작할 때 지운다.
  if (address.endsWith('@demo.kr')) fail('@demo.kr 이메일은 쓸 수 없습니다.');
  const displayName = String(name).trim();
  if (!displayName || displayName.length > 30) fail('이름은 1~30자로 입력해 주세요.');
  if (String(password).length < MIN_STAFF_PASSWORD || password.length > 100) fail(`비밀번호는 ${MIN_STAFF_PASSWORD}~100자여야 합니다.`);

  await store.tx(async (repo) => {
    // 이미 있는 계정의 역할이나 비밀번호는 바꾸지 않는다.
    const created = await repo.createUser({
      email: address, name: displayName, role, sport: role === 'coach' ? sport : null, password: hashPassword(password),
    });
    if (!created) fail('이미 가입한 이메일입니다.');
  });
  return address;
}
