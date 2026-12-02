// GitHub Pages 데모용. lib/crypto.js 대신 쓴다.
// 보안 기능이 아니다. 실제 비밀번호나 개인정보를 넣지 않는다.
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('');

// 평문 저장만 피하는 단순 해시
export function hashPassword(password) {
  let h = 2166136261;
  for (const ch of password) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return (h >>> 0).toString(16);
}
export const checkPassword = (password, stored) => hashPassword(password) === stored;
