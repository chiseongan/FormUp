"""5초짜리 인사이드 패스 시범 클립(시험용 선 그림 애니메이션)을 60fps 프레임으로 그린다."""
import os
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator

W, H, FPS, DUR = 720, 900, 60, 5.0
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'frames')
os.makedirs(OUT, exist_ok=True)
BG, LINE, BALL, GROUND = (19, 32, 63), (143, 176, 255), (240, 122, 58), (60, 76, 112)

J = ['head', 'neck', 'hip', 'lknee', 'lfoot', 'rknee', 'rfoot', 'lelbow', 'lhand', 'relbow', 'rhand']
KF = [
    (0.0, dict(head=(268, 340), neck=(265, 390), hip=(260, 520), lknee=(250, 640), lfoot=(240, 755), rknee=(285, 640), rfoot=(300, 755), lelbow=(232, 450), lhand=(218, 512), relbow=(298, 450), rhand=(312, 512))),
    (1.2, dict(head=(352, 346), neck=(346, 396), hip=(332, 526), lknee=(430, 646), lfoot=(463, 755), rknee=(292, 642), rfoot=(252, 742), lelbow=(300, 442), lhand=(268, 484), relbow=(392, 440), rhand=(424, 470))),
    (1.9, dict(head=(356, 348), neck=(350, 398), hip=(348, 528), lknee=(432, 648), lfoot=(463, 755), rknee=(300, 650), rfoot=(232, 700), lelbow=(304, 440), lhand=(270, 478), relbow=(396, 438), rhand=(430, 466))),
    (2.4, dict(head=(366, 350), neck=(360, 400), hip=(362, 528), lknee=(434, 648), lfoot=(463, 755), rknee=(410, 652), rfoot=(440, 742), lelbow=(312, 444), lhand=(280, 486), relbow=(404, 440), rhand=(440, 470))),
    (3.2, dict(head=(390, 352), neck=(388, 402), hip=(392, 530), lknee=(440, 648), lfoot=(463, 755), rknee=(470, 640), rfoot=(560, 716), lelbow=(340, 448), lhand=(310, 494), relbow=(430, 446), rhand=(466, 478))),
    (5.0, dict(head=(410, 340), neck=(408, 390), hip=(404, 520), lknee=(446, 642), lfoot=(463, 755), rknee=(478, 646), rfoot=(520, 755), lelbow=(386, 452), lhand=(378, 514), relbow=(432, 452), rhand=(440, 514))),
]
BALL_X, BALL_Y, R, HIT = 488, 731, 24, 2.4


def ease(u):
    return u * u * (3 - 2 * u)


_TS = [k[0] for k in KF]
_PC = {k: PchipInterpolator(_TS, [kf[1][k] for kf in KF]) for k in J}


def pose(t):
    # 키프레임마다 멈췄다 가던(구간별 이즈) 보간을 PCHIP으로: 차는 발이 임팩트에서 멈추지 않고 이어진다
    t = min(max(t, _TS[0]), _TS[-1])
    return {k: tuple(float(v) for v in _PC[k](t)) for k in J}


def frame(i):
    t = i / FPS
    p = pose(t)
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    d.line([(0, 768), (W, 768)], fill=GROUND, width=4)
    seg = [('neck', 'hip'), ('hip', 'lknee'), ('lknee', 'lfoot'), ('hip', 'rknee'), ('rknee', 'rfoot'),
           ('neck', 'lelbow'), ('lelbow', 'lhand'), ('neck', 'relbow'), ('relbow', 'rhand')]
    for a, b in seg:
        d.line([p[a], p[b]], fill=LINE, width=16, joint='curve')
    for k in J[1:]:
        x, y = p[k]
        d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=LINE)
    hx, hy = p['head']
    d.ellipse([hx - 34, hy - 34, hx + 34, hy + 34], fill=LINE)
    bx = BALL_X + (0 if t < HIT else (t - HIT) ** 0.9 * 420)
    if bx < W + R:
        d.ellipse([bx - R, BALL_Y - R, bx + R, BALL_Y + R], fill=BALL)
    im.save(f'{OUT}/f{i:04d}.png')


for i in range(int(FPS * DUR)):
    frame(i)
print('frames', int(FPS * DUR))
