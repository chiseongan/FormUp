// 배포한 서버가 저장소와 같은 내용을 내보내는지 확인한다.
// 사용: npm run verify:deploy [서버 주소]   (주소를 생략하면 README의 배포 서버)
// 확인하는 것: 앱 캐시 버전(sw.js), public/lessons/ 의 모든 영상·사진이 같은 파일인지(SHA-256), 영상의 구간 요청.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv[2] ?? 'https://formup-982138836276.asia-northeast3.run.app').replace(/\/$/, '');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };

const get = async (path, init) => {
  try {
    return await fetch(`${base}${path}`, { cache: 'no-store', ...init });
  } catch (err) {
    return { status: 0, error: err.message };
  }
};

// 1) 앱 캐시 버전: 이게 다르면 설치한 앱이 새 화면을 받지 못한다.
const cacheOf = (text) => /const CACHE = '([^']+)'/.exec(text)?.[1];
const localCache = cacheOf(readFileSync(join(root, 'public/sw.js'), 'utf8'));
const sw = await get('/sw.js');
const liveCache = sw.status === 200 ? cacheOf(await sw.text()) : null;
check(liveCache === localCache, `앱 캐시 버전이 달라요: 서버 ${liveCache ?? '응답 없음'}, 저장소 ${localCache}`);

// 2) public/lessons/ 의 파일을 하나씩 비교한다.
const dir = join(root, 'public/lessons');
const files = readdirSync(dir).filter((f) => /\.(mp4|jpg|png|webp)$/.test(f)).sort();
let same = 0;
for (const name of files) {
  const res = await get(`/lessons/${name}`);
  if (res.status !== 200) { check(false, `${name}: 서버가 ${res.status || res.error}로 응답해요`); continue; }
  const live = Buffer.from(await res.arrayBuffer());
  const local = readFileSync(join(dir, name));
  if (sha(live) === sha(local)) same += 1;
  else check(false, `${name}: 서버 파일이 저장소와 달라요 (서버 ${live.length}바이트, 저장소 ${local.length}바이트)`);
}

// 3) 영상은 구간 요청으로 받을 수 있어야 한다(휴대폰에서 끌어 보기).
const sample = files.find((f) => f.endsWith('.mp4'));
if (sample) {
  const part = await get(`/lessons/${sample}`, { headers: { Range: 'bytes=0-99' } });
  check(part.status === 206, `${sample}: 구간 요청이 ${part.status}로 응답해요 (206이어야 해요)`);
}

console.log(`서버: ${base}`);
console.log(`앱 캐시 버전: ${liveCache ?? '확인 못 함'} (저장소 ${localCache})`);
console.log(`영상·사진: ${files.length}개 중 ${same}개가 저장소와 같아요`);
if (problems.length > 0) {
  console.log(`\n문제 ${problems.length}개`);
  for (const p of problems) console.log(`- ${p}`);
  process.exit(1);
}
console.log('모두 같아요.');
