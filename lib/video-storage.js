// 영상 파일 저장소. 세 가지 모두 put / get(범위) / delete 를 제공한다.
import fs from 'node:fs/promises';
import path from 'node:path';

// 테스트용
export function memoryStorage() {
  const files = new Map();
  return {
    files,
    async put(key, bytes) { files.set(key, Buffer.from(bytes)); },
    async get(key, start, end) { return files.get(key)?.subarray(start, end + 1) ?? null; },
    async delete(key) { files.delete(key); },
  };
}

// 개발용: 내 컴퓨터의 폴더
export function folderStorage(dir) {
  const file = (key) => path.join(dir, path.basename(key));
  return {
    async put(key, bytes) {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file(key), bytes);
    },
    async get(key, start, end) {
      let handle;
      try {
        handle = await fs.open(file(key));
        const buffer = Buffer.alloc(end - start + 1);
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, start);
        return buffer.subarray(0, bytesRead);
      } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
      } finally {
        await handle?.close();
      }
    },
    async delete(key) { await fs.rm(file(key), { force: true }); },
  };
}

// 운영용: Google Cloud Storage 비공개 버킷. Cloud Run 의 서비스 계정 권한을 쓴다.
export function gcsStorage(bucket, request = fetch) {
  let token = { value: null, expires: 0 };
  async function authorization() {
    if (Date.now() >= token.expires) {
      const res = await request('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
        headers: { 'Metadata-Flavor': 'Google' },
      });
      if (!res.ok) throw new Error(`저장소 인증 실패 (${res.status})`);
      const data = await res.json();
      token = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
    }
    return `Bearer ${token.value}`;
  }
  async function call(url, { headers, ...options } = {}) {
    return request(url, {
      ...options,
      headers: { Authorization: await authorization(), ...headers },
      signal: AbortSignal.timeout(120_000),
    });
  }
  const api = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o`;
  const object = (key) => `${api}/${encodeURIComponent(key)}`;

  return {
    async put(key, bytes, contentType) {
      const url = `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(key)}`;
      const res = await call(url, { method: 'POST', headers: { 'Content-Type': contentType }, body: bytes });
      if (!res.ok) throw new Error(`영상 저장 실패 (${res.status})`);
    },
    async get(key, start, end) {
      const res = await call(`${object(key)}?alt=media`, { headers: { Range: `bytes=${start}-${end}` } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`영상 읽기 실패 (${res.status})`);
      return Buffer.from(await res.arrayBuffer());
    },
    async delete(key) {
      const res = await call(object(key), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`영상 삭제 실패 (${res.status})`);
    },
  };
}
