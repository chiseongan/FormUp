// 올린 영상을 ffmpeg 로 변환한다.
// - 어느 브라우저에서나 재생되는 H.264 MP4, 긴 변 1280 이하, 30fps, 앞 60초
// - 촬영 위치를 포함한 부가 정보와 소리는 버린다 (자세를 보는 데 필요 없다)
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const MAX_SECONDS = 60;

// ffmpeg 에는 DB 접속 문자열 같은 환경 변수를 넘기지 않는다.
const env = Object.fromEntries(['PATH', 'SystemRoot', 'TEMP', 'TMP'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));

export function convertArgs(input, output, contentType) {
  return [
    '-hide_banner', '-loglevel', 'error', '-nostdin',
    // 업로드한 파일이 다른 파일이나 주소를 읽게 만들지 못하도록 형식과 프로토콜을 고정한다.
    '-protocol_whitelist', 'file',
    '-f', contentType === 'video/webm' ? 'matroska' : 'mov',
    '-i', input,
    '-t', String(MAX_SECONDS),
    '-map', '0:V:0', '-an', '-sn', '-dn',
    '-map_metadata', '-1', '-map_chapters', '-1',
    '-vf', 'scale=w=min(1280\\,iw):h=min(1280\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-maxrate', '3M', '-bufsize', '6M',
    '-pix_fmt', 'yuv420p', '-threads', '2',
    '-movflags', '+faststart', '-f', 'mp4', '-y', output,
  ];
}

// ffmpeg 가 없으면 null
export async function createConverter(command = process.env.FFMPEG_PATH || 'ffmpeg') {
  try {
    await run(command, ['-version'], { env, timeout: 10_000 });
  } catch {
    return null;
  }
  return async function convert(bytes, contentType) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'formup-video-'));
    try {
      const input = path.join(dir, 'input');
      const output = path.join(dir, 'output.mp4');
      await fs.writeFile(input, bytes);
      await run(command, convertArgs(input, output, contentType), { env, timeout: 150_000, maxBuffer: 1024 * 1024 });
      const converted = await fs.readFile(output);
      if (!converted.length) throw new Error('빈 결과');
      return { bytes: converted, contentType: 'video/mp4' };
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  };
}
