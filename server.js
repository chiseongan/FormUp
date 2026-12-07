import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApi, ApiError } from './lib/api.js';
import { VIDEO } from './lib/catalog.js';
import { createVideoService } from './lib/videos.js';
import { folderStorage, gcsStorage } from './lib/video-storage.js';
import { createConverter, MAX_SECONDS } from './lib/transcode.js';
import os from 'node:os';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { openPostgres, openEmbedded } from './lib/store-pg.js';
import { seedDemo, removeDemo } from './lib/seed.js';
import { createMailer, consoleMailer } from './lib/mailer.js';

const root = path.dirname(fileURLToPath(import.meta.url));

// 정해 둔 파일만 내보낸다.
const STATIC = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/theme.js': ['theme.js', 'text/javascript'],
  '/clip.js': ['clip.js', 'text/javascript'],
  '/ui.js': ['ui.js', 'text/javascript'],
  '/records.js': ['records.js', 'text/javascript'],
  '/fonts/fonts.css': ['fonts/fonts.css', 'text/css'],
  '/style.css': ['style.css', 'text/css'],
  '/sw.js': ['sw.js', 'text/javascript'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon-180.png': ['icon-180.png', 'image/png'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
  '/og.png': ['og.png', 'image/png'],
  '/robots.txt': ['robots.txt', 'text/plain'],
};

// 공유 미리보기의 그림 주소는 절대 주소여야 한다. APP_URL 이 있으면 그것을, 없으면 요청받은 주소를 쓴다.
const originOf = (req, production) => {
  const fixed = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (fixed) return fixed;
  const host = String(req.headers.host ?? '');
  return /^[\w.-]+(:\d+)?$/.test(host) ? `${production ? 'https' : 'http'}://${host}` : 'http://localhost';
};

// 이 사이트의 파일만 실행하고, 다른 사이트가 화면을 틀(iframe)에 넣지 못하게 한다.
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// 파일은 바뀌었을 때만 다시 읽고, 압축한 결과를 함께 보관한다.
const loaded = new Map();
function loadStatic(name, type, origin = '') {
  const full = path.join(root, 'public', name);
  const { mtimeMs } = fs.statSync(full);
  // 첫 화면(index.html)은 주소를 채워 넣으므로 주소마다 따로 보관한다.
  const key = name === 'index.html' ? `${full}|${origin}` : full;
  if (loaded.size > 50) loaded.clear();
  let entry = loaded.get(key);
  if (entry?.mtimeMs !== mtimeMs) {
    let raw = fs.readFileSync(full);
    if (name === 'index.html') raw = Buffer.from(raw.toString('utf8').replaceAll('__ORIGIN__', origin));
    // 글자로 된 파일만 압축한다. 그림과 폰트는 이미 압축된 형식이다.
    const text = /^(text|application)\//.test(type);
    entry = {
      mtimeMs, raw,
      br: text ? zlib.brotliCompressSync(raw) : null,
      gzip: text ? zlib.gzipSync(raw) : null,
      etag: `W/"${createHash('sha1').update(raw).digest('base64url')}"`,
    };
    loaded.set(key, entry);
  }
  return entry;
}

const MAX_PARALLEL_UPLOADS = 2; // 영상은 메모리에 담아 변환하므로 동시 업로드를 제한한다.
const CHUNK = 4 * 1024 * 1024;

async function readVideo(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > VIDEO.maxBytes) throw new ApiError(413, '영상이 너무 커요.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// "bytes=시작-끝" 요청을 해석한다. 휴대폰의 영상 재생에 필요하다.
function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : { invalid: true };
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10_000) throw new ApiError(413, '요청이 너무 커요.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object') return body;
  } catch { /* 아래에서 처리 */ }
  throw new ApiError(400, '요청 형식이 올바르지 않아요.');
}

// production: HTTPS 를 처리하는 프록시(Cloud Run 등) 뒤에서 실행한다.
// 프록시 없이 직접 노출하면 X-Forwarded-For 를 속일 수 있으므로 켜지 않는다.
export function createServer(store, { production = false, storage = null, convert = null, mail = null } = {}) {
  const videos = storage && createVideoService(store, storage, convert);
  const api = createApi(store, { mail, video: storage && {
    maxBytes: VIDEO.maxBytes, days: VIDEO.days, types: VIDEO.types, converted: Boolean(convert), maxSeconds: MAX_SECONDS,
  } });
  let uploading = 0;
  // 만료되거나 삭제한 영상 정리: 시작할 때, 한 시간마다, 삭제 요청 뒤
  const purge = () => videos?.purge().catch((err) => console.error('영상 정리 실패:', err.message));
  purge();
  const timer = setInterval(purge, 3600e3);
  timer.unref();
  const clientIp = (req) => (production && req.headers['x-forwarded-for']?.split(',').at(-1).trim())
    || req.socket.remoteAddress;
  const server = http.createServer(async (req, res) => {
    const send = (status, type, payload, headers = {}) => {
      const contentType = /^(image|font|video)\//.test(type) ? type : `${type}; charset=utf-8`;
      res.writeHead(status, { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', ...SECURITY_HEADERS,
        ...(production && { 'Strict-Transport-Security': 'max-age=31536000' }), ...headers });
      res.end(payload);
    };
    // 앱 파일은 매번 바뀌었는지 확인(바뀌지 않았으면 304), 폰트는 30일 동안 그대로 쓴다.
    const sendFile = (name, type, cache = 'no-cache') => {
      const file = loadStatic(name, type, originOf(req, production));
      const headers = { 'Cache-Control': cache, ETag: file.etag, ...(file.br && { Vary: 'Accept-Encoding' }) };
      if (req.headers['if-none-match'] === file.etag) return send(304, type, undefined, headers);
      const accepted = String(req.headers['accept-encoding'] ?? '');
      const encoding = file.br && /\bbr\b/.test(accepted) ? 'br' : file.gzip && /\bgzip\b/.test(accepted) ? 'gzip' : null;
      return send(200, type, encoding ? file[encoding] : file.raw, { ...headers, ...(encoding && { 'Content-Encoding': encoding }) });
    };
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      // 서버가 살아 있는지 확인하는 경로. 개인 정보와 데이터베이스는 건드리지 않는다.
      // Cloud Run 은 /healthz 를 앞단에서 가로채므로 /health 도 함께 받는다.
      if (pathname === '/healthz' || pathname === '/health') return send(200, 'text/plain', 'ok', { 'Cache-Control': 'no-store' });
      if (!pathname.startsWith('/api/')) {
        // 폰트 조각은 이름 형식이 맞는 파일만 내준다.
        const font = /^\/fonts\/(PretendardVariable\.subset\.[0-9]+\.woff2)$/.exec(pathname)?.[1];
        if (font && fs.existsSync(path.join(root, 'public', 'fonts', font))) {
          return sendFile(path.join('fonts', font), 'font/woff2', 'public, max-age=2592000');
        }
        // 강의 사진 카드는 이름 형식이 맞는 파일만 내준다.
        const card = /^\/lessons\/([\w-]+\.(?:webp|jpg|png|mp4))$/.exec(pathname)?.[1];
        if (card && fs.existsSync(path.join(root, 'public', 'lessons', card))) {
          // 영상은 휴대폰에서 구간 이동이 되도록 범위 요청을 받는다.
          if (card.endsWith('.mp4')) {
            const file = loadStatic(path.join('lessons', card), 'video/mp4');
            const range = byteRange(req.headers.range, file.raw.length);
            const base = { 'Cache-Control': 'no-cache', ETag: file.etag, 'Accept-Ranges': 'bytes' };
            if (range?.invalid) return send(416, 'text/plain', '', { 'Content-Range': `bytes */${file.raw.length}` });
            if (!range) return send(200, 'video/mp4', file.raw, { ...base, 'Content-Length': file.raw.length });
            const part = file.raw.subarray(range.start, range.end + 1);
            return send(206, 'video/mp4', part, { ...base, 'Content-Length': part.length, 'Content-Range': `bytes ${range.start}-${range.end}/${file.raw.length}` });
          }
          return sendFile(path.join('lessons', card), card.endsWith('.png') ? 'image/png' : card.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');
        }
        const file = Object.hasOwn(STATIC, pathname) && STATIC[pathname];
        if (!file) return send(404, 'text/plain', 'Not found');
        return sendFile(file[0], file[1]);
      }
      const videoPath = /^\/api\/submissions\/([\w-]+)\/video$/.exec(pathname);
      const token = /(?:^|; )sid=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
      if (videoPath) {
        if (!videos) throw new ApiError(503, '영상 업로드는 준비 중이에요.');
        const id = videoPath[1];
        if (req.method === 'GET') {
          const video = await videos.find(token, id);
          const range = byteRange(req.headers.range, video.size);
          if (range?.invalid) return send(416, 'text/plain', '', { 'Content-Range': `bytes */${video.size}` });
          const start = range?.start ?? 0;
          // 범위 요청은 나눠서 돌려준다.
          const end = range ? Math.min(range.end, start + CHUNK - 1) : video.size - 1;
          const bytes = await videos.read(video, start, end);
          res.writeHead(range ? 206 : 200, {
            ...SECURITY_HEADERS,
            'X-Content-Type-Options': 'nosniff',
            'Content-Type': video.contentType,
            'Content-Length': bytes.length,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'private, no-store',
            ...(range && { 'Content-Range': `bytes ${start}-${start + bytes.length - 1}/${video.size}` }),
          });
          return res.end(bytes);
        }
        if (req.method !== 'POST') throw new ApiError(404, '없는 경로예요.');
        // video/* 형식은 다른 사이트에서 몰래 보낼 수 없다(브라우저가 사전 확인을 요구).
        const contentType = String(req.headers['content-type']);
        await videos.checkUpload(token, id, {
          contentType,
          size: Number(req.headers['content-length'] ?? 0),
          consent: req.headers['x-video-consent'] === 'yes',
        });
        if (uploading >= MAX_PARALLEL_UPLOADS) throw new ApiError(503, '업로드가 몰려 있어요. 잠시 뒤 다시 시도해 주세요.');
        uploading += 1;
        try {
          const video = await videos.save(token, id, await readVideo(req), contentType);
          return send(200, 'application/json', JSON.stringify({ video }));
        } finally {
          uploading -= 1;
        }
      }
      // JSON 요청만 받아 다른 사이트의 폼 전송을 막는다.
      if (req.method !== 'GET' && !req.headers['content-type']?.startsWith('application/json')) {
        throw new ApiError(415, 'JSON 요청만 받아요.');
      }
      const removal = req.method === 'POST' && /^\/api\/submissions\/([\w-]+)\/video\/delete$/.exec(pathname);
      if (removal) {
        if (!videos) throw new ApiError(503, '영상 업로드는 준비 중이에요.');
        await videos.remove(token, removal[1]);
        return send(200, 'application/json', '{"ok":true}');
      }
      const result = await api(req.method, pathname, await readBody(req), token, clientIp(req));
      const headers = result.token === undefined ? {} : {
        'Set-Cookie': `sid=${result.token}; HttpOnly; SameSite=Strict;${production ? ' Secure;' : ''} Path=/; Max-Age=${result.token ? 604800 : 0}`,
      };
      // 계정이나 프로필을 지웠으면 영상 파일도 바로 지운다.
      if (req.method === 'POST' && pathname.endsWith('/delete')) await purge();
      send(200, 'application/json', JSON.stringify(result.data), headers);
    } catch (err) {
      if (!(err instanceof ApiError)) console.error(err);
      const known = err instanceof ApiError;
      send(known ? err.status : 500, 'application/json', JSON.stringify({ error: known ? err.message : '서버 오류가 발생했어요.' }));
    }
  });
  server.on('close', () => clearInterval(timer));
  return server;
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
  const convert = await createConverter();
  // VIDEO_BUCKET 이 있으면 Cloud Storage, 개발 환경이면 내 컴퓨터의 폴더. 둘 다 아니면 업로드를 끈다.
  const storage = process.env.VIDEO_BUCKET ? gcsStorage(process.env.VIDEO_BUCKET)
    : process.env.DATABASE_URL ? null
      : folderStorage(process.env.FORMUP_VIDEO_DIR || path.join(os.homedir(), '.formup', 'videos'));
  // 변환할 수 없으면 배포 서버에서는 업로드를 끈다. 개발 환경에서는 원본을 저장한다.
  if (!convert) console.warn('ffmpeg 가 없어 영상을 변환하지 않습니다.');
  // 메일 설정이 없으면 개발 환경에서는 터미널에 출력하고, 배포 서버에서는 기능을 끈다.
  const mail = createMailer() ?? (production || process.env.DATABASE_URL ? null : consoleMailer(`http://localhost:${port}`));
  createServer(store, { production, convert, mail, storage: production && !convert ? null : storage }).listen(port, host, () => console.log(`FormUp: http://localhost:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => { await store.close(); process.exit(0); });
  }
}
