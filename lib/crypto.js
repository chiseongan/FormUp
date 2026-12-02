// 서버용 암호 함수. 브라우저 데모는 pages/crypto.js 로 바꿔 쓴다.
import crypto from 'node:crypto';

export const newId = () => crypto.randomBytes(9).toString('base64url');

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
}

export function checkPassword(password, stored) {
  const [salt] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hashPassword(password, salt)), Buffer.from(stored));
}
