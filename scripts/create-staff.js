// 코치·클럽 계정을 대화형으로 만든다. 비밀번호는 화면에 표시하지 않는다.
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { openPostgres } from '../lib/store-pg.js';
import { createStaff, MIN_STAFF_PASSWORD } from '../lib/staff.js';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL 환경 변수를 설정해 주세요.');
  process.exit(1);
}

let hidden = false;
const output = new Writable({
  write(chunk, encoding, done) {
    if (!hidden) process.stdout.write(chunk, encoding);
    done();
  },
});
const rl = readline.createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
const lines = rl[Symbol.asyncIterator]();
async function ask(question, { secret = false } = {}) {
  process.stdout.write(question);
  hidden = secret;
  const { value, done } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write('\n');
  if (done) throw new Error('입력이 중단되었습니다.');
  return value;
}

let store;
try {
  const role = (await ask('역할 (coach = 종목 코치, club = 클럽 코치): ')).trim();
  const sport = role === 'coach' ? (await ask('종목 (soccer, baseball, basketball): ')).trim() : null;
  const email = await ask('이메일: ');
  const name = await ask('이름: ');
  const password = await ask(`비밀번호 (${MIN_STAFF_PASSWORD}자 이상, 화면에 안 보임): `, { secret: true });
  if (await ask('비밀번호 확인: ', { secret: true }) !== password) throw new Error('비밀번호가 서로 다릅니다.');

  store = await openPostgres(process.env.DATABASE_URL);
  if ((await store.pending()).length) throw new Error('먼저 npm run db:migrate 를 실행하세요.');
  console.log(`만들었습니다: ${await createStaff(store, { role, sport, email, name, password })}`);
} catch (err) {
  console.error(`실패: ${err.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
  await store?.close();
}
