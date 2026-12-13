# 시범 클립 생성 코드

`public/lessons/`의 시범 클립(선 그림 스켈레톤, 5초, 60fps)과 오픈포즈 영상을 만드는 코드입니다. 서버는 이 코드를 쓰지 않습니다. 클립을 고칠 때만 씁니다.

## 준비

Python 3.10 이상, ffmpeg

```
pip install numpy scipy pillow
```

## 파일

| 파일 | 내용 |
| --- | --- |
| `engine.py` | 공통 엔진: 몸 관절 계산(키프레임, IK), 카메라, 선 그림·오픈포즈 프레임 그리기, `render()` |
| `skills.py` | 축구 4개: 인스텝 킥, 인사이드 트래핑, 아웃사이드 드리블, 시저스 페인트 |
| `baseball.py` | 야구 5개: 타격 스윙, 기본 투구 폼, 땅볼 포구, 플라이 포구, 기본 던지기 |
| `basketball.py` | 농구 5개: 원핸드 점프슛, 레이업, 체스트 패스, 한 손 드리블, 양손 드리블 |
| `inside_pass/` | 인사이드 패스(처음 만든 2D 방식). `make_clip.py` 측면, `make_front.py` 정면, `make_pose.py` 오픈포즈 |
| `check2.py` | 원하는 시각의 미리보기 한 장: `python3 check2.py basketball layup 1.3 1.5 1.7` → `/tmp/c_layup.png` |
| `check_jumps.py` | 프레임 튐 검사: `python3 check_jumps.py baseball batting` |

좌표: x = 목표 방향(앞), y = 선수의 왼쪽, z = 위, 단위 m.

## 만들기

이 폴더에서 실행합니다. 프레임은 `out/<기술>/<side|front>/`, 오픈포즈 프레임은 `out/<기술>/<side|front>_pose/`(30fps)에 생깁니다.

```
python3 skills.py instep_kick        # 축구 (이름을 빼면 전부)
python3 baseball.py batting          # 야구
python3 basketball.py layup          # 농구
```

영상으로 묶기(파일 이름은 `public/lessons/`의 이름과 같게):

```
ffmpeg -framerate 60 -i out/layup/side/f%04d.png -c:v libx264 -pix_fmt yuv420p -crf 24 -preset veryfast -g 1 -keyint_min 1 -sc_threshold 0 -movflags +faststart bk_layup-side.mp4
ffmpeg -i out/layup/side/f0102.png -q:v 4 bk_layup-side.jpg
```

- `-g 1`(모든 프레임이 키프레임)은 플레이어에서 앞뒤로 끌거나 한 프레임씩 넘길 때 바로 그 프레임이 나오게 하려는 설정이라 빼면 안 됩니다.
- 영상을 `public/lessons/`에 넣은 뒤 `python3 keyframes.py`로 점검하세요. 외부에서 받은 영상은 키프레임 간격이 길 때가 있고, `--fix`를 붙이면 다시 인코딩해 줍니다.
- 앞글자: 축구는 없음(`instep_kick-side.mp4`), 야구 `bb_`, 농구 `bk_`.
- 포스터 프레임 번호: 점프슛 79, 레이업 102, 체스트 패스 78, 한 손 드리블 6, 양손 드리블 40.
- 클립을 바꾸면 `public/sw.js`의 캐시 버전을 올려야 예전 영상이 남지 않습니다.

## 고친 뒤 확인

1. `check_jumps.py`로 해당 기술을 검사합니다. 값이 0.1 m/프레임² 아래면 매끄럽습니다(농구 5개는 0.08 아래).
2. `check2.py`로 바꾼 구간을 몇 장 봅니다.
