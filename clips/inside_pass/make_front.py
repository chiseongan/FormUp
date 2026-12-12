"""정면(받는 사람 쪽)에서 본 인사이드 패스 시험 클립. 선수가 카메라를 향해 공을 보낸다."""
import os
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator

W, H, FPS, DUR = 720, 900, 60, 5.0
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'frames_front')
os.makedirs(OUT, exist_ok=True)
BG, LINE, BALL, GROUND, FOOT = (19, 32, 63), (143, 176, 255), (240, 122, 58), (60, 76, 112), (200, 216, 255)

# 화면 기준: 선수 왼발(디딤발)은 화면 오른쪽, 오른발(차는 발)은 화면 왼쪽.
J = ['head', 'neck', 'pelvis', 'lhip', 'rhip', 'lknee', 'lfoot', 'rknee', 'rfoot', 'lelbow', 'lhand', 'relbow', 'rhand']
KF = [
    (0.0, dict(head=(360, 360), neck=(360, 410), pelvis=(360, 530), lhip=(382, 530), rhip=(338, 530), lknee=(390, 630), lfoot=(396, 720), rknee=(330, 630), rfoot=(324, 720), lelbow=(402, 455), lhand=(410, 515), relbow=(318, 455), rhand=(310, 515)), 0.82),
    (1.2, dict(head=(372, 330), neck=(372, 384), pelvis=(368, 520), lhip=(394, 520), rhip=(342, 520), lknee=(428, 640), lfoot=(436, 755), rknee=(326, 632), rfoot=(300, 708), lelbow=(430, 430), lhand=(470, 470), relbow=(312, 430), rhand=(272, 462)), 1.0),
    (1.9, dict(head=(376, 328), neck=(376, 382), pelvis=(370, 520), lhip=(396, 520), rhip=(344, 520), lknee=(430, 640), lfoot=(436, 755), rknee=(318, 628), rfoot=(290, 690), lelbow=(434, 428), lhand=(476, 466), relbow=(314, 428), rhand=(272, 456)), 1.0),
    (2.4, dict(head=(370, 332), neck=(370, 386), pelvis=(366, 522), lhip=(392, 522), rhip=(340, 522), lknee=(430, 642), lfoot=(436, 755), rknee=(316, 636), rfoot=(312, 738), lelbow=(430, 432), lhand=(470, 474), relbow=(310, 432), rhand=(270, 466)), 1.0),
    (3.2, dict(head=(364, 336), neck=(364, 390), pelvis=(362, 524), lhip=(388, 524), rhip=(336, 524), lknee=(428, 644), lfoot=(436, 755), rknee=(318, 650), rfoot=(318, 790), lelbow=(424, 440), lhand=(458, 488), relbow=(306, 440), rhand=(274, 482)), 1.0),
    (5.0, dict(head=(360, 340), neck=(360, 392), pelvis=(360, 526), lhip=(384, 526), rhip=(336, 526), lknee=(406, 644), lfoot=(420, 755), rknee=(322, 644), rfoot=(312, 760), lelbow=(398, 450), lhand=(404, 512), relbow=(322, 450), rhand=(316, 512)), 1.0),
]
BALL_X, BALL_Y, R, HIT = 348, 734, 24, 2.4


def ease(u):
    return u * u * (3 - 2 * u)


_TS = [k[0] for k in KF]
_PC = {k: PchipInterpolator(_TS, [kf[1][k] for kf in KF]) for k in J}
_PS = PchipInterpolator(_TS, [kf[2] for kf in KF])


def pose(t):
    # 키프레임마다 멈췄다 가던(구간별 이즈) 보간을 PCHIP으로: 차는 발이 임팩트에서 멈추지 않고 이어진다
    t = min(max(t, _TS[0]), _TS[-1])
    return {k: tuple(float(v) for v in _PC[k](t)) for k in J}, float(_PS(t))


def frame(i):
    t = i / FPS
    p, s = pose(t)
    cx, gy = 360, 770
    q = {k: (cx + (x - cx) * s, gy + (y - gy) * s) for k, (x, y) in p.items()}
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    d.line([(0, 768), (W, 768)], fill=GROUND, width=4)
    seg = [('neck', 'pelvis'), ('lhip', 'rhip'), ('lhip', 'lknee'), ('lknee', 'lfoot'), ('rhip', 'rknee'), ('rknee', 'rfoot'),
           ('neck', 'lelbow'), ('lelbow', 'lhand'), ('neck', 'relbow'), ('relbow', 'rhand')]
    # ball behind the kicking foot until impact, then it comes toward the camera
    if t < HIT:
        bx, by, br = BALL_X, BALL_Y, R
    else:
        k = t - HIT
        bx, by, br = BALL_X - 20 * k, BALL_Y + 140 * k ** 1.3, R * (1 + 1.6 * k ** 1.2)
    ball_front = t >= HIT + 0.05
    if not ball_front and by - br < H:
        d.ellipse([bx - br, by - br, bx + br, by + br], fill=BALL)
    for a, b in seg:
        d.line([q[a], q[b]], fill=LINE, width=int(16 * s), joint='curve')
    hx, hy = q['head']
    d.ellipse([hx - 34 * s, hy - 34 * s, hx + 34 * s, hy + 34 * s], fill=LINE)
    # feet: plant foot points at camera (short tall shape), kicking foot turned out (wide flat shape)
    lx, ly = q['lfoot']
    d.ellipse([lx - 16 * s, ly - 10 * s, lx + 16 * s, ly + 14 * s], fill=FOOT)
    rx, ry = q['rfoot']
    grow = 1 + max(0, (ry - 740) / 160)
    d.ellipse([rx - 40 * s * grow, ry - 11 * s * grow, rx + 14 * s * grow, ry + 13 * s * grow], fill=FOOT)
    if ball_front and by - br < H:
        d.ellipse([bx - br, by - br, bx + br, by + br], fill=BALL)
    im.save(f'{OUT}/f{i:04d}.png')


for i in range(int(FPS * DUR)):
    frame(i)
print('frames', int(FPS * DUR))
