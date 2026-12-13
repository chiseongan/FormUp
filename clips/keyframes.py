"""public/lessons/ 의 mp4가 모두 '프레임마다 키프레임'인지 확인하고, 아니면 다시 인코딩한다.

  python3 keyframes.py          # 점검만 (키프레임이 아닌 프레임이 있는 파일을 알려 줌)
  python3 keyframes.py --fix    # 해당 파일을 -g 1 로 다시 인코딩해 같은 자리에 덮어쓰기

외부에서 받은 영상은 키프레임 간격이 길어 끌어서 볼 때 끊기므로, 넣기 전에 한 번 돌린다.
ffmpeg가 PATH에 없으면 imageio-ffmpeg 패키지의 실행 파일을 쓴다.
"""
import re, shutil, subprocess, sys, tempfile
from pathlib import Path

def ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()

def frames(ff, path, keys_only):
    cmd = [ff, '-v', 'info', *(['-skip_frame', 'nokey'] if keys_only else []), '-i', str(path), '-f', 'null', '-']
    out = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
    return int(re.findall(r'frame=\s*(\d+)', out)[-1])

def main():
    fix = '--fix' in sys.argv
    ff = ffmpeg()
    root = Path(__file__).resolve().parent.parent / 'public' / 'lessons'
    bad = []
    for p in sorted(root.glob('*.mp4')):
        total, keys = frames(ff, p, False), frames(ff, p, True)
        if keys != total:
            bad.append(p)
            print(f'{p.name}: 키프레임 {keys}/{total}')
    if not bad:
        print('모든 영상이 프레임마다 키프레임입니다.')
        return
    if not fix:
        print(f'{len(bad)}개 파일이 해당돼요. --fix 로 다시 인코딩하세요.')
        return
    for p in bad:
        tmp = Path(tempfile.mkdtemp()) / p.name
        subprocess.run([ff, '-v', 'error', '-y', '-i', str(p), '-c:v', 'libx264', '-g', '1', '-keyint_min', '1',
                        '-sc_threshold', '0', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p',
                        '-movflags', '+faststart', '-an', str(tmp)], check=True)
        shutil.move(tmp, p)
        print('다시 인코딩:', p.name)

main()
