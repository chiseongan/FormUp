// DATABASE_URL 이 가리키는 빈 DB에 테이블을 만든다.
import { openPostgres } from '../lib/store-pg.js';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL 환경 변수를 설정해 주세요.');
  process.exit(1);
}
const store = await openPostgres(process.env.DATABASE_URL);
try {
  if (await store.hasSchema()) console.log('이미 테이블이 있어 아무것도 바꾸지 않았습니다.');
  else {
    await store.initSchema();
    console.log('테이블을 만들었습니다.');
  }
} finally {
  await store.close();
}
