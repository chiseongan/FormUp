// 서버 없이 API를 브라우저에서 실행한다. 데이터는 이 브라우저에만 남는다.
import { createApi } from './lib/api.js';
import { createMemoryStore } from './lib/store-memory.js';
import { seedDemo } from './lib/seed.js';

const KEY = 'formup-demo-db';
const TOKEN = 'formup-demo-token';

async function request(path, body) {
  // 탭을 여러 개 열어도 최신 데이터를 쓰도록 요청마다 다시 읽는다.
  const store = createMemoryStore(
    JSON.parse(localStorage.getItem(KEY) ?? '{}'),
    (db) => localStorage.setItem(KEY, JSON.stringify(db)),
  );
  await seedDemo(store);
  const handle = createApi(store);
  // 로그인 상태는 탭마다 따로 두어, 학부모와 코치를 나란히 시연할 수 있게 한다.
  const result = await handle(body === undefined ? 'GET' : 'POST', `/api${path}`, body ?? {}, sessionStorage.getItem(TOKEN));
  if (result.token !== undefined) sessionStorage.setItem(TOKEN, result.token);
  return structuredClone(result.data);
}

// 요청이 겹쳐 서로 덮어쓰지 않도록 차례대로 처리한다.
let queue = Promise.resolve();
globalThis.formupApi = (path, body) => {
  const run = queue.then(() => request(path, body));
  queue = run.catch(() => {});
  return run;
};
