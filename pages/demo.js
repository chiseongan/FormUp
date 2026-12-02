// 서버 없이 API를 브라우저에서 실행한다.
import { createApi } from './lib/api.js';
import { openStore, seedDemo } from './lib/store.js';

const TOKEN = 'formup-demo-token';

globalThis.formupApi = async (path, body) => {
  // 탭을 여러 개 열어도 최신 데이터를 쓰도록 요청마다 다시 읽는다.
  const store = openStore();
  seedDemo(store);
  const handle = createApi(store);
  // 로그인 상태는 탭마다 따로 두어, 학부모와 코치를 나란히 시연할 수 있게 한다.
  const result = handle(body === undefined ? 'GET' : 'POST', `/api${path}`, body ?? {}, sessionStorage.getItem(TOKEN));
  if (result.token !== undefined) sessionStorage.setItem(TOKEN, result.token);
  return structuredClone(result.data);
};
