"""인사이드 패스 1 — 포즈 컨트롤용 OpenPose 뼈대 영상(측면·정면).

3D 관절 좌표 하나로 두 카메라를 투영해서, 측면과 정면 동작이 정확히 같은 순간을 보여 준다.
좌표: x = 패스 방향(앞), y = 선수의 왼쪽, z = 위. 단위 m. 공 중심은 (0, 0, 0.11).
"""
import os, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import PchipInterpolator

S, FPS, DUR = 1024, 30, 5.0
if len(sys.argv) > 1:
    FPS = int(sys.argv[1])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'pose')
BALL_R, HIT = 0.11, 2.4

# ── 키프레임 (시각, 골반 xyz, 몸통 기울기 x, 왼발목 xyz, 왼발 방향°, 오른발목 xyz, 오른발 방향°, 팔 모드)
# 발 방향 0° = 앞(+x), -90° = 선수의 오른쪽(T자). 디딤발은 공 옆, 주먹 하나(10cm) 간격.
LP = 0.26  # 디딤발 y: 공 반지름 0.11 + 간격 0.10 + 발 반폭 0.05
KF = [
    # t     pelvis              lean  L ankle              Lyaw  R ankle               Ryaw  arm
    (0.00, (-0.62, 0.13, 0.93), 0.02, (-0.62, 0.24, 0.08),   0, (-0.62, 0.02, 0.08),    0, 0.0),
    (0.40, (-0.60, 0.13, 0.92), 0.04, (-0.62, 0.24, 0.08),   0, (-0.62, 0.02, 0.08),    0, 0.1),
    (0.80, (-0.36, 0.14, 0.92), 0.06, (-0.30, 0.25, 0.17),   0, (-0.60, 0.02, 0.09),  -10, 0.5),
    (1.20, (-0.12, 0.15, 0.86), 0.08, (-0.04, LP,   0.08),   0, (-0.46, 0.01, 0.17),  -60, 0.9),  # 디딤발 착지
    (1.90, (-0.07, 0.15, 0.85), 0.08, (-0.04, LP,   0.08),   0, (-0.44, 0.03, 0.12),  -90, 1.0),  # 발목 고정, T자
    (2.40, (-0.01, 0.15, 0.85), 0.09, (-0.04, LP,   0.08),   0, (-0.165, 0.03, 0.11), -90, 1.0),  # 임팩트
    (3.20, ( 0.06, 0.15, 0.86), 0.07, (-0.04, LP,   0.08),   0, ( 0.30, 0.03, 0.20),  -90, 1.0),  # 일직선 밀기
    (3.40, ( 0.08, 0.15, 0.86), 0.06, (-0.04, LP,   0.08),   0, ( 0.36, 0.03, 0.22),  -90, 1.0),  # 피니시 버티기 시작
    (4.40, ( 0.08, 0.15, 0.86), 0.06, (-0.04, LP,   0.08),   0, ( 0.36, 0.03, 0.22),  -90, 1.0),  # 버티기 끝
    (5.00, ( 0.08, 0.14, 0.91), 0.03, (-0.04, LP,   0.08),   0, ( 0.20, 0.04, 0.08),  -45, 0.3),
]
T = np.array([k[0] for k in KF])


def series(get):
    return PchipInterpolator(T, np.array([get(k) for k in KF], dtype=float), axis=0)


I_PEL = series(lambda k: k[1]); I_LEAN = series(lambda k: k[2])
I_LA = series(lambda k: k[3]); I_LY = series(lambda k: k[4])
I_RA = series(lambda k: k[5]); I_RY = series(lambda k: k[6]); I_ARM = series(lambda k: k[7])

THIGH, SHIN = 0.46, 0.45


def knee(hip, ank, hint):
    d_vec = ank - hip; d = np.linalg.norm(d_vec)
    d = min(d, THIGH + SHIN - 1e-3); u = d_vec / np.linalg.norm(d_vec)
    s = (THIGH ** 2 - SHIN ** 2 + d * d) / (2 * d)
    h = math.sqrt(max(THIGH ** 2 - s * s, 0))
    v = hint - np.dot(hint, u) * u; v /= np.linalg.norm(v)
    return hip + s * u + h * v


def yawdir(deg):
    r = math.radians(deg); return np.array([math.cos(r), math.sin(r), 0.0])


def skeleton(t):
    pel = I_PEL(t); lean = float(I_LEAN(t)); arm = float(I_ARM(t))
    la = I_LA(t); ra = I_RA(t); ly = yawdir(float(I_LY(t))); ry = yawdir(float(I_RY(t)))
    lhip = pel + [0, 0.10, 0]; rhip = pel + [0, -0.10, 0]
    neck = pel + [lean * 1.6, 0.0, 0.55]
    lsho = neck + [-0.01, 0.18, -0.03]; rsho = neck + [-0.01, -0.18, -0.03]
    # 팔: 서 있을 때는 아래로, 킥 때는 균형을 잡으려 옆으로 벌림
    def arm_pts(sho, side, a):
        down_e, down_w = np.array([0, side * 0.04, -0.29]), np.array([0.04, side * 0.06, -0.56])
        out_e, out_w = np.array([-0.04, side * 0.22, -0.20]), np.array([0.02, side * 0.44, -0.32])
        if side < 0:  # 오른팔은 조금 덜 벌린다
            out_e, out_w = np.array([0.04, side * 0.18, -0.22]), np.array([0.12, side * 0.34, -0.36])
        return sho + down_e + (out_e - down_e) * a, sho + down_w + (out_w - down_w) * a
    lelb, lwri = arm_pts(lsho, 1, arm); relb, rwri = arm_pts(rsho, -1, arm)
    lkn = knee(lhip, la, np.array([1.0, 0.05, 0.0]))
    rkn = knee(rhip, ra, ry * 0.7 + np.array([0.6, 0, 0.1]))
    nose = neck + [0.11, 0.0, 0.13]
    reye = nose + [-0.02, -0.035, 0.035]; leye = nose + [-0.02, 0.035, 0.035]
    rear = neck + [0.0, -0.075, 0.16]; lear = neck + [0.0, 0.075, 0.16]
    def foot(a, dirv):
        return a + dirv * 0.18 + [0, 0, -0.06], a - dirv * 0.06 + [0, 0, -0.06]
    lt, lh = foot(la, ly); rt, rh = foot(ra, ry)
    P = [nose, neck, rsho, relb, rwri, lsho, lelb, lwri, rhip, rkn, ra, lhip, lkn, la, reye, leye, rear, lear]
    return np.array(P), dict(rtoe=rt, rheel=rh, ltoe=lt, lheel=lh)


def ball(t):
    if t < HIT:
        return np.array([0, 0, BALL_R])
    dt = t - HIT
    return np.array([2.2 * dt - 0.25 * dt * dt, 0, BALL_R])  # 패스 라인(y=0)을 따라 곧게


# ── 카메라 (정지)
def cam_side(p):  # 선수의 오른쪽에서 (y = -6), 선수는 화면 오른쪽을 향함
    depth = p[..., 1] + 6.0; f = S / 2.7 * 6.0
    return np.stack([S / 2 + (p[..., 0] + 0.05) * f / depth, S * 0.52 - (p[..., 2] - 0.88) * f / depth], -1)


def cam_front(p):  # 패스 방향 정면(x = +7)에서, 디딤발이 화면 오른쪽
    depth = 7.0 - p[..., 0]; f = S / 2.5 * 7.0
    return np.stack([S / 2 + (p[..., 1] - 0.10) * f / depth, S * 0.52 - (p[..., 2] - 0.88) * f / depth], -1)


LIMBS = [(1, 2), (1, 5), (2, 3), (3, 4), (5, 6), (6, 7), (1, 8), (8, 9), (9, 10), (1, 11), (11, 12), (12, 13),
         (1, 0), (0, 14), (14, 16), (0, 15), (15, 17)]
COLORS = [(255, 0, 0), (255, 85, 0), (255, 170, 0), (255, 255, 0), (170, 255, 0), (85, 255, 0), (0, 255, 0),
          (0, 255, 85), (0, 255, 170), (0, 255, 255), (0, 170, 255), (0, 85, 255), (0, 0, 255), (85, 0, 255),
          (170, 0, 255), (255, 0, 255), (255, 0, 170), (255, 0, 85)]
STICK, RAD = 9, 9


def limb_poly(a, b, w):
    c = (a + b) / 2; L = np.linalg.norm(b - a) / 2
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    pts = []
    for k in range(0, 360, 10):
        r = math.radians(k)
        x, y = L * math.cos(r), w * math.sin(r)
        pts.append((c[0] + x * math.cos(ang) - y * math.sin(ang), c[1] + x * math.sin(ang) + y * math.cos(ang)))
    return pts


def draw_pose(img, P2, F2, feet=True):
    for i, (a, b) in enumerate(LIMBS):
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).polygon(limb_poly(P2[a], P2[b], STICK), fill=COLORS[i] + (153,))
        img.alpha_composite(layer)
    if feet:  # 발끝·뒤꿈치 (DWPose 방식 확장) — 발 방향(T자)이 핵심이라 포함
        for side, col in (('r', (0, 255, 255)), ('l', (0, 85, 255))):
            ank = P2[10 if side == 'r' else 13]
            for key in ('toe', 'heel'):
                layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
                ImageDraw.Draw(layer).polygon(limb_poly(ank, F2[side + key], STICK * 0.8), fill=col + (153,))
                img.alpha_composite(layer)
    d = ImageDraw.Draw(img)
    for i, (x, y) in enumerate(P2):
        d.ellipse([x - RAD, y - RAD, x + RAD, y + RAD], fill=COLORS[i])
    if feet:
        for key, col in (('rtoe', (0, 255, 255)), ('rheel', (0, 255, 255)), ('ltoe', (0, 85, 255)), ('lheel', (0, 85, 255))):
            x, y = F2[key]; d.ellipse([x - RAD * .8, y - RAD * .8, x + RAD * .8, y + RAD * .8], fill=col)


def project(cam, t):
    P, F = skeleton(t)
    return cam(P), {k: cam(v) for k, v in F.items()}


FONT = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 30) if os.path.exists(
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc') else ImageFont.load_default()
PHASES = [(0, 1.0, '준비 · 한 걸음'), (1.0, 1.6, '① 디딤발 공 옆, 주먹 하나'), (1.6, 2.2, '② 발목 고정 · T자'),
          (2.2, 2.7, '③ 임팩트 (복숭아뼈 아래)'), (2.7, 3.4, '④ 일직선으로 밀기'), (3.4, 4.4, '⑤ 피니시 버티기'),
          (4.4, 5.1, '정리')]


def preview(t, cam, label):
    img = Image.new('RGBA', (S, S), (16, 20, 34, 255)); d = ImageDraw.Draw(img)
    # 바닥 격자 + 패스 라인
    for gx in np.arange(-1.5, 2.6, 0.5):
        a, b = cam(np.array([gx, -1.2, 0])), cam(np.array([gx, 1.4, 0])); d.line([tuple(a), tuple(b)], fill=(40, 48, 70), width=2)
    for gy in np.arange(-1.0, 1.5, 0.5):
        a, b = cam(np.array([-1.5, gy, 0])), cam(np.array([2.5, gy, 0])); d.line([tuple(a), tuple(b)], fill=(40, 48, 70), width=2)
    a, b = cam(np.array([-1.5, 0, 0])), cam(np.array([2.5, 0, 0])); d.line([tuple(a), tuple(b)], fill=(255, 176, 32), width=3)
    P2, F2 = project(cam, t)
    bc = ball(t); c = cam(bc); r = (cam(bc + [0, 0, BALL_R])[1] - c[1])
    side = cam is cam_side
    if not side:
        d.ellipse([c[0] - abs(r), c[1] - abs(r), c[0] + abs(r), c[1] + abs(r)], fill=(240, 122, 58))
    draw_pose(img, P2, F2)
    if side:  # 측면에서는 공이 카메라 쪽에 있어 디딤발을 가린다
        ImageDraw.Draw(img).ellipse([c[0] - abs(r), c[1] - abs(r), c[0] + abs(r), c[1] + abs(r)], fill=(240, 122, 58))
    d = ImageDraw.Draw(img)
    d.text((28, 22), label, font=FONT, fill=(200, 210, 255))
    d.text((28, 62), f'{t:4.2f}s', font=FONT, fill=(255, 176, 32))
    for a0, a1, txt in PHASES:
        if a0 <= t < a1:
            d.text((28, S - 70), txt, font=FONT, fill=(255, 255, 255))
    return img


def render():
    n = int(FPS * DUR)
    dirs = {k: f'{OUT}/{k}' for k in ('side', 'front', 'side18', 'front18', 'prev')}
    for p in dirs.values():
        os.makedirs(p, exist_ok=True)
    for i in range(n):
        t = i / FPS
        for name, cam in (('side', cam_side), ('front', cam_front)):
            P2, F2 = project(cam, t)
            for feet, key in ((True, name), (False, name + '18')):
                img = Image.new('RGBA', (S, S), (0, 0, 0, 255)); draw_pose(img, P2, F2, feet)
                img.convert('RGB').save(f'{dirs[key]}/f{i:04d}.png')
        a = preview(t, cam_side, '측면 (선수의 오른쪽)'); b = preview(t, cam_front, '정면 (패스 방향)')
        both = Image.new('RGB', (S * 2, S)); both.paste(a.convert('RGB'), (0, 0)); both.paste(b.convert('RGB'), (S, 0))
        both.resize((S, S // 2)).save(f'{dirs["prev"]}/f{i:04d}.png')
    print('frames', n)


if __name__ == '__main__':
    render()
