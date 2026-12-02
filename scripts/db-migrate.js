// DATABASE_URL 이 가리키는 DB에 아직 적용하지 않은 마이그레이션을 적용한다.
import { openPostgres } from '../lib/store-pg.js';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL 환경 변수를 설정해 주세요.');
  process.exit(1);
}
const store = await openPostgres(process.env.DATABASE_URL);
try {
  const applied = await store.migrate();
  console.log(applied.length ? `적용: ${applied.join(', ')}` : '적용할 변경이 없습니다.');
} finally {
  await store.close();
}
