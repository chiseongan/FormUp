// GitHub Pages에 올릴 정적 데모를 dist/ 에 만든다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const at = (...p) => path.join(root, ...p);

function replace(file, from, to) {
  const source = fs.readFileSync(file, 'utf8');
  if (!source.includes(from)) throw new Error(`${file} 에서 찾을 수 없음: ${from}`);
  fs.writeFileSync(file, source.replace(from, () => to));
}

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(at('public'), dist, { recursive: true });
fs.mkdirSync(path.join(dist, 'lib'));
for (const name of ['api.js', 'catalog.js', 'analysis.js', 'time.js', 'store-memory.js', 'seed.js']) fs.copyFileSync(at('lib', name), path.join(dist, 'lib', name));
fs.copyFileSync(at('pages', 'crypto.js'), path.join(dist, 'lib', 'crypto.js'));
fs.copyFileSync(at('pages', 'demo.js'), path.join(dist, 'demo.js'));

const index = path.join(dist, 'index.html');
replace(index, '<script type="module" src="./app.js"></script>', '<script type="module" src="./demo.js"></script>\n  <script type="module" src="./app.js"></script>');
replace(index, '<div id="message"', '<p class="demo-banner">시연용 데모입니다. 데이터는 이 브라우저에만 저장됩니다. 실제 비밀번호나 개인정보를 넣지 마세요.<br>코치·클럽 계정: coach.basketball@demo.kr, club@demo.kr (비밀번호 demo1234)</p>\n  <div id="message"');
replace(path.join(dist, 'sw.js'), "'./icon-192.png'", "'./icon-192.png', './demo.js', './lib/api.js', './lib/crypto.js', './lib/catalog.js', './lib/analysis.js', './lib/time.js', './lib/store-memory.js', './lib/seed.js'");
console.log('dist/ 생성 완료');
