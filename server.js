import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApi, ApiError } from './lib/api.js';
import os from 'node:os';
import { openPostgres, openEmbedded } from './lib/store-pg.js';
import { seedDemo, removeDemo } from './lib/seed.js';

const root = path.dirname(fileURLToPath(import.meta.url));

// 정해 둔 파일만 내보낸다.
const STATIC = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/sw.js': ['sw.js', 'text/javascript'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon-180.png': ['icon-180.png', 'image/png'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
};

// 이 사이트의 파일만 실행하고, 다른 사이트가 화면을 틀(iframe)에 넣지 못하게 한다.
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10_000) throw new ApiError(413, '요청이 너무 큽니다.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object') return body;
  } catch { /* 아래에서 처리 */ }
  throw new ApiError(400, '요청 형식이 올바르지 않습니다.');
}

// production: HTTPS 를 처리하는 프록시(Cloud Run 등) 뒤에서 실행한다.
// 프록시 없이 직접 노출하면 X-Forwarded-For 를 속일 수 있으므로 켜지 않는다.
export function createServer(store, { production = false } = {}) {
  const api = createApi(store);
  const clientIp = (req) => (production && req.headers['x-forwarded-for']?.split(',').at(-1).trim())
    || req.socket.remoteAddress;
  return http.createServer(async (req, res) => {
    const send = (status, type, payload, headers = {}) => {
      const contentType = type.startsWith('image/') ? type : `${type}; charset=utf-8`;
      res.writeHead(status, { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', ...SECURITY_HEADERS,
        ...(production && { 'Strict-Transport-Security': 'max-age=31536000' }), ...headers });
      res.end(payload);
    };
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      if (!pathname.startsWith('/api/')) {
        const file = Object.hasOwn(STATIC, pathname) && STATIC[pathname];
        if (!file) return send(404, 'text/plain', 'Not found');
        return send(200, file[1], fs.readFileSync(path.join(root, 'public', file[0])));
      }
      // JSON 요청만 받아 다른 사이트의 폼 전송을 막는다.
      if (req.method !== 'GET' && !req.headers['content-type']?.startsWith('application/json')) {
        throw new ApiError(415, 'JSON 요청만 받습니다.');
      }
      const token = /(?:^|; )sid=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
      const result = await api(req.method, pathname, await readBody(req), token, clientIp(req));
      const headers = result.token === undefined ? {} : {
        'Set-Cookie': `sid=${result.token}; HttpOnly; SameSite=Strict;${production ? ' Secure;' : ''} Path=/; Max-Age=${result.token ? 604800 : 0}`,
      };
      send(200, 'application/json', JSON.stringify(result.data), headers);
    } catch (err) {
      if (!(err instanceof ApiError)) console.error(err);
      const known = err instanceof ApiError;
      send(known ? err.status : 500, 'application/json', JSON.stringify({ error: known ? err.message : '서버 오류가 발생했습니다.' }));
    }
  });
}

// DATABASE_URL 이 있으면 PostgreSQL 서버, 없으면 내장 PostgreSQL을 쓴다.
async function openStore() {
  if (process.env.DATABASE_URL) {
    const store = await openPostgres(process.env.DATABASE_URL);
    if ((await store.pending()).length) throw new Error('DB 구조가 최신이 아닙니다. 먼저 npm run db:migrate 를 실행하세요.');
    return store;
  }
  // 동기화 폴더(OneDrive 등)에서 DB 파일이 깨지지 않도록 사용자 폴더에 둔다.
  const store = await openEmbedded(process.env.FORMUP_DB_DIR || path.join(os.homedir(), '.formup', 'db'));
  await store.migrate();
  return store;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const production = process.env.NODE_ENV === 'production';
  // 배포 환경의 디스크는 사라질 수 있으므로 내장 DB를 쓰지 않는다.
  if (production && !process.env.DATABASE_URL) throw new Error('production 에서는 DATABASE_URL 이 필요합니다.');
  const store = await openStore();
  // HOST=0.0.0.0 이면 같은 와이파이의 휴대폰에서 접속할 수 있다.
  const host = process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1');
  // 데모 계정은 비밀번호가 공개되어 있으므로 이 컴퓨터의 개발용 DB에서만 쓴다.
  if (host === '127.0.0.1' && !process.env.DATABASE_URL) await seedDemo(store);
  else await removeDemo(store);
  const port = Number(process.env.PORT) || 3000;
  createServer(store, { production }).listen(port, host, () => console.log(`FormUp: http://localhost:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => { await store.close(); process.exit(0); });
  }
}
