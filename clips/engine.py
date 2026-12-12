"""3D 관절 키프레임 → 측면·정면 선 그림 클립(60fps)과 OpenPose 뼈대 프레임.

좌표: x = 앞(목표 방향), y = 선수의 왼쪽, z = 위. 단위 m.
측면 카메라는 선수의 오른쪽(y < 0)에서, 정면 카메라는 앞(+x)에서 선수를 본다.
"""
import math, os
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator

W, H, FPS, DUR = 720, 900, 60, 5.0
BALL_R = 0.11
THIGH, SHIN = 0.46, 0.45
BG, NEAR, FAR = (19, 32, 63), (143, 176, 255), (86, 110, 176)
BALLC, BALLFAR, GROUND, CONE, SIGHT = (240, 122, 58), (176, 92, 50), (60, 76, 112), (255, 176, 32), (255, 214, 120)

FIELDS = ['pel', 'yaw', 'syaw', 'lf', 'ls', 'roll', 'la', 'lyaw', 'lpit', 'lpoint', 'ra', 'ryaw', 'rpit', 'rpoint', 'ab', 'sw', 'gaze',
          'lw', 'lwk', 'rw', 'rwk', 'leh', 'reh', 'bat', 'wl', 'sperp']
DEFAULT = dict(yaw=0, syaw=0, lf=0.03, ls=0, roll=0, lyaw=0, lpit=0, lpoint=0, ryaw=0, rpit=0, rpoint=0, ab=0.1, sw=0, gaze=0.3,
               lw=(0, 0, 0), lwk=0, rw=(0, 0, 0), rwk=0, leh=(0, 0, -1), reh=(0, 0, -1), bat=(0, 0, 1), wl=(0, 0, 0), sperp=0)
UPPER, FORE = 0.30, 0.28


def keyframes(kfs):
    """빠진 값은 앞 키프레임 값을 이어받는다(멈춤). sparse=True 인 키는 적은 값만 고정하고 나머지는 앞뒤 사이를 그대로 잇는다."""
    rows, prev, given = [], dict(DEFAULT), []
    for k in kfs:
        cur = dict(prev); cur.update({a: b for a, b in k.items() if a != 'sparse'}); rows.append(cur); prev = cur
        given.append(set(k) if k.get('sparse') else None)
    interp = {}
    for f in FIELDS:
        idx = [i for i, g in enumerate(given) if g is None or f in g]
        T = np.array([rows[i]['t'] for i in idx])
        interp[f] = PchipInterpolator(T, np.array([np.atleast_1d(rows[i][f]) for i in idx], float), axis=0)
    t0, t1 = rows[0]['t'], rows[-1]['t']
    # sparse 키에 적지 않은 값은 다음 키가 이어받지 않도록, 그 키에서의 보간값으로 바꿔 둔다
    for i, g in enumerate(given):
        if g is not None:
            for f in FIELDS:
                if f not in g:
                    v = interp[f](rows[i]['t']); rows[i][f] = v if np.ndim(rows[0][f]) else float(v[0])

    def at(t):
        t = min(max(t, t0), t1)
        return {f: (interp[f](t) if np.ndim(rows[0][f]) else float(interp[f](t)[0])) for f in FIELDS}
    return at


def fdir(deg, pit=0.0):
    y, p = math.radians(deg), math.radians(pit)
    return np.array([math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p)])


def ik(hip, ank, hint, A=THIGH, B=SHIN, fb=None):
    dv = ank - hip; d = np.linalg.norm(dv); u = dv / d
    d = min(d, A + B - 1e-3)
    s = (A ** 2 - B ** 2 + d * d) / (2 * d); h = math.sqrt(max(A ** 2 - s * s, 0))
    hint = np.asarray(hint, float); hn = np.linalg.norm(hint) + 1e-9
    v = (hint - np.dot(hint, u) * u) / hn
    if fb is not None:
        # 힌트가 팔 방향과 거의 겹치면 굽는 쪽이 한 프레임 만에 뒤집힌다 → 그때만 보조 방향(fb)을 서서히 섞는다
        m = np.linalg.norm(v); w = max(0.0, 1 - m / 0.35) * 0.6
        if w > 0:
            fb = np.asarray(fb, float); v = v + w * (fb - np.dot(fb, u) * u)
    v /= (np.linalg.norm(v) + 1e-9)
    return hip + s * u + h * v


def body(p):
    pel = np.array(p['pel'], float); yaw = p['yaw']
    f = fdir(yaw); l = np.array([-f[1], f[0], 0.0]); z = np.array([0, 0, 1.0])
    J = {}
    # roll: 몸 전체를 왼쪽(+)으로 기울인 각도. 골반·어깨 선도 같이 기운다.
    r = math.radians(p.get('roll', 0)); up = math.cos(r) * z + math.sin(r) * l; lr = math.cos(r) * l - math.sin(r) * z
    J['lhip'], J['rhip'] = pel + 0.10 * lr, pel - 0.10 * lr
    fs = fdir(yaw + p.get('syaw', 0)); ls_ = np.array([-fs[1], fs[0], 0.0]); lrs = math.cos(r) * ls_ - math.sin(r) * z
    off = 1.6 * p['lf'] * fs + 1.6 * p['ls'] * ls_ + np.array(p.get('wl', (0, 0, 0)), float) * np.array([1, 1, 0])  # wl: 세계 좌표로 상체 기울이기
    J['neck'] = pel + off + math.sqrt(max(0.55 ** 2 - float(off @ off), 0.1)) * up
    k = min(max(p.get('sperp', 0), 0), 1)
    if k > 0:  # 어깨선을 척추와 직각으로: 척추가 기울면 한쪽 어깨는 내려가고 반대쪽은 올라간다
        sp = J['neck'] - pel; sp /= np.linalg.norm(sp)
        q = lrs - np.dot(lrs, sp) * sp; q /= np.linalg.norm(q)
        lrs = (1 - k) * lrs + k * q; lrs /= np.linalg.norm(lrs)
        up = (1 - k) * up + k * sp; up /= np.linalg.norm(up)
    J['lsho'], J['rsho'] = J['neck'] + 0.18 * lrs - 0.03 * up, J['neck'] - 0.18 * lrs - 0.03 * up
    f, l = fs, ls_  # 팔·머리는 어깨 방향 기준
    for side, s in (('l', 1), ('r', -1)):
        a = p['ab']; sw = p['sw'] * (1 if side == 'l' else -1)
        e = 0.04 * s * l - 0.29 * z + (0.18 * s * l + 0.09 * z) * a + 0.13 * sw * f
        w = 0.04 * f + 0.06 * s * l - 0.56 * z + (0.36 * s * l + 0.22 * z) * a + 0.28 * sw * f + 0.08 * abs(sw) * z
        J[side + 'elb'], J[side + 'wri'] = J[side + 'sho'] + e, J[side + 'sho'] + w
        k = min(max(p.get(side + 'wk', 0), 0), 1)
        if k > 0:  # 손목 위치를 직접 정한 경우: 팔꿈치는 IK
            wr = (1 - k) * J[side + 'wri'] + k * np.array(p[side + 'w'], float)
            J[side + 'wri'] = wr
            eh = np.array(p[side + 'eh'], float) + 1e-3
            if k < 1:  # 기본 팔 자세에서 손목 지정으로 넘어가는 동안: 굽는 방향과 팔꿈치 자리를 같이 서서히 옮긴다
                pe = J[side + 'elb'] - J[side + 'sho']
                eh = (1 - k) * pe / np.linalg.norm(pe) + k * eh / np.linalg.norm(eh)
                ie = ik(J[side + 'sho'], wr, eh, UPPER, FORE)
                J[side + 'elb'] = ie + (1 - k) ** 3 * (J[side + 'sho'] + pe - ie)
            else:
                J[side + 'elb'] = ik(J[side + 'sho'], wr, eh, UPPER, FORE)
            pn = p.get(side + 'plane')
            if pn is not None:  # 팔꿈치를 정해진 평면(예: 슛 방향 세로면) 안에 둔다
                ep = elbow_in_plane(J[side + 'sho'], wr, np.array(pn, float), float(p.get(side + 'planeb', 1.0)))
                pk = min(max(p.get(side + 'planek', 1.0), 0), 1)
                if pk < 1:  # 평면 구속을 서서히 풀 때: 원 위에서 두 점 사이를 잇는다
                    c = J[side + 'sho'] + (ep - J[side + 'sho']) @ (wr - J[side + 'sho']) / max(float((wr - J[side + 'sho']) @ (wr - J[side + 'sho'])), 1e-9) * (wr - J[side + 'sho'])
                    v = (1 - pk) * (J[side + 'elb'] - c) + pk * (ep - c); nv = np.linalg.norm(v)
                    ep = c + v / nv * np.linalg.norm(ep - c) if nv > 1e-6 else ep
                J[side + 'elb'] = ep
    g = p['gaze']
    J['head'] = J['neck'] + (0.03 + 0.05 * g) * f + (0.15 - 0.04 * g) * up
    J['nose'] = J['head'] + 0.09 * f - 0.03 * z * (1 + g)
    J['look'] = fdir(yaw, -(8 + 52 * g))
    J['reye'], J['leye'] = J['nose'] - 0.02 * f - 0.035 * l + 0.035 * z, J['nose'] - 0.02 * f + 0.035 * l + 0.035 * z
    J['rear'], J['lear'] = J['neck'] - 0.075 * l + 0.16 * z, J['neck'] + 0.075 * l + 0.16 * z
    for side in 'lr':
        ank = np.array(p[side + 'a'], float); d = fdir(p[side + 'yaw'], p[side + 'pit']); hd = fdir(p[side + 'yaw'])
        J[side + 'ank'] = ank
        hint = 0.7 * hd + 0.6 * f + 0.1 * z
        J[side + 'kne'] = ik(J[side + 'hip'], ank, hint)
        pt = min(max(p.get(side + 'point', 0), 0), 1)  # 1 = 발등을 쭉 펴 정강이와 일직선
        shin = ank - J[side + 'kne']; shin /= np.linalg.norm(shin)
        d = (1 - pt) * d + pt * shin; d /= np.linalg.norm(d)
        J[side + 'toe'] = ank + 0.18 * d - 0.06 * z * (1 - pt)
        J[side + 'heel'] = ank - 0.06 * ((1 - pt) * hd + pt * d) - 0.06 * z * (1 - pt) + 0.03 * pt * (J[side + 'kne'] - ank) / 0.45
    for side, e in (p.get('_elb') or {}).items():   # smooth_elbows가 미리 다듬어 둔 팔꿈치
        J[side + 'elb'] = np.array(e, float)
    return J


def elbow_in_plane(sho, wr, n, bend=1.0, A=UPPER, B=FORE):
    """어깨-손목 거리로 정해지는 팔꿈치 원과 법선 n 평면의 교점(해석적). 두 교점 중 hint_e(보통 IK 팔꿈치)에 가까운 쪽.
    교점이 없으면 평면에 가장 가까운 점. 프레임 사이에 튀지 않도록 연속적으로 변한다."""
    n = n / np.linalg.norm(n); dv = wr - sho; d = np.linalg.norm(dv); u = dv / d
    d = min(d, A + B - 1e-3)
    s_ = (A ** 2 - B ** 2 + d * d) / (2 * d); h = math.sqrt(max(A ** 2 - s_ * s_, 0))
    a = np.cross(u, [0, 0, 1.0])
    if np.linalg.norm(a) < 1e-6:
        a = np.cross(u, [1.0, 0, 0])
    v1 = a / np.linalg.norm(a); v2 = np.cross(u, v1)
    c0 = s_ * float(n @ u); p1, p2 = h * float(n @ v1), h * float(n @ v2); R = math.hypot(p1, p2)
    phi = math.atan2(p2, p1)
    pt = lambda th: sho + s_ * u + h * (math.cos(th) * v1 + math.sin(th) * v2)
    if R < 1e-9:
        return pt(0.0)
    x = -c0 / R
    if x >= 1:
        return pt(phi)
    if x <= -1:
        return pt(phi + math.pi)
    dth = math.acos(x); ea, eb = pt(phi + dth), pt(phi - dth)
    # 팔꿈치는 항상 어깨→손목 선의 같은 쪽(굽는 방향)에 둔다: 팔이 펴질 때만 두 해가 만나므로 튀지 않는다
    sg = float(np.cross(dv, ea - sho) @ n)
    return ea if sg * bend > 0 else eb


class Cam:
    """카메라는 목표점(center, 추적 시 x를 따라감)에서 dist 떨어져 수평으로 본다.
    kind: side(선수 오른쪽) / front(앞) / back(뒤) / 숫자(바라보는 방향 각도°)."""
    ANG = {'side': 90, 'front': 180, 'back': 0}

    def __init__(self, kind, dist, width=2.7, center=(0.0, 0.1), follow=None, zc=0.88, ycen=0.55):
        self.kind = kind
        a = math.radians(self.ANG.get(kind, kind if not isinstance(kind, str) else 0))
        self.fwd = np.array([math.cos(a), math.sin(a), 0.0]); self.right = np.array([math.sin(a), -math.cos(a), 0.0])
        self.dist, self.center, self.follow, self.zc, self.ycen = dist, center, follow, zc, ycen
        self.f = W / width * dist; self.t = 0

    def at(self, t):
        self.t = t; return self

    def _c(self):
        cx, cy = self.center
        return (cx + self.follow(self.t), cy) if self.follow else (cx, cy)

    def _tgt(self):
        cx, cy = self._c(); return np.array([cx, cy, 0.0])

    def depth(self, P):
        P = np.asarray(P, float); return (P - (self._tgt() - self.dist * self.fwd)) @ self.fwd

    def __call__(self, P):
        P = np.asarray(P, float); d = self.depth(P); u = (P - self._tgt()) @ self.right
        return np.stack([W / 2 + u * self.f / d, H * self.ycen - (P[..., 2] - self.zc) * self.f / d], -1)


SEGS = [('neck', 'lsho', 14), ('neck', 'rsho', 14), ('lsho', 'lelb', 14), ('lelb', 'lwri', 13), ('rsho', 'relb', 14),
        ('relb', 'rwri', 13), ('neck', 'lhip', 16), ('neck', 'rhip', 16), ('lhip', 'rhip', 16),
        ('lhip', 'lkne', 16), ('lkne', 'lank', 15), ('rhip', 'rkne', 16), ('rkne', 'rank', 15),
        ('lank', 'ltoe', 12), ('lank', 'lheel', 10), ('rank', 'rtoe', 12), ('rank', 'rheel', 10)]


def mix(a, b, k):
    return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))


def line_frame(J, cam, ball=None, cones=(), ground_marks=None, sight=False, props=()):
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    mid = (J['lhip'] + J['rhip']) / 2
    pd = cam.depth(mid)
    # 바닥: 선수가 서 있는 깊이의 바닥선 (+ 달릴 때는 1m 눈금)
    base = float(cam(np.array([mid[0], mid[1], 0.0]))[1])
    d.line([(0, base), (W, base)], fill=GROUND, width=4)
    if ground_marks is not None and cam.kind == 'side':
        for gx in ground_marks:
            a = cam(np.array([gx, mid[1], 0.0]))
            d.line([(a[0], base), (a[0], base + 16)], fill=GROUND, width=5)
    items = []
    for a, b, w in SEGS:
        items.append((float(cam.depth((J[a] + J[b]) / 2)), 'seg', (J[a], J[b], w)))
    items.append((float(cam.depth(J['head'])), 'head', J['head']))
    if ball is not None:
        items.append((float(cam.depth(ball)), 'ball', ball))
    for c in cones:
        items.append((float(cam.depth(c)), 'cone', c))
    for pr in props:
        if pr[0] == 'bat':
            items.append((float(cam.depth((pr[1] + pr[2]) / 2)) - 0.01, 'bat', pr[1:]))
        elif pr[0] == 'shadow':
            c = cam(pr[1]); r = 0.12 * cam.f / float(cam.depth(pr[1]))
            d.ellipse([c[0] - r, c[1] - r * 0.35, c[0] + r, c[1] + r * 0.35], fill=(44, 56, 88))
        elif pr[0] == 'poly':
            items.append((float(np.mean([cam.depth(p) for p in pr[1]])), 'poly', pr[1:]))
        else:
            items.append((float(cam.depth(pr[1])) - (0.02 if pr[0] in ('bb', 'bk') else 0.0), pr[0], pr[1]))
    items.sort(key=lambda it: -it[0])
    for dep, kind, obj in items:
        k = min(max((dep - pd) / 0.22, 0), 1)
        if kind == 'seg':
            A, B, w = obj; a, b = cam(A), cam(B); col = mix(NEAR, FAR, k)
            d.line([tuple(a), tuple(b)], fill=col, width=w)
            for q in (a, b):
                r = w / 2 - 0.5; d.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=col)
        elif kind == 'head':
            c = cam(obj); r = 0.12 * cam.f / dep
            d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=mix(NEAR, FAR, k * 0.5))
        elif kind == 'ball':
            if dep < 1.2:
                continue
            c = cam(obj); r = BALL_R * cam.f / dep
            d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=BALLC if k < 0.5 else BALLFAR)
        elif kind == 'bat':
            a, b = cam(obj[0]), cam(obj[1]); kn = cam(obj[0] + (obj[1] - obj[0]) * 0.35)
            d.line([tuple(a), tuple(kn)], fill=(196, 156, 100), width=7)
            d.line([tuple(kn), tuple(b)], fill=(222, 184, 128), width=12)
            r = 6; d.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], fill=(222, 184, 128))
        elif kind == 'glove':
            c = cam(obj); r = 0.10 * cam.f / dep
            d.ellipse([c[0] - r, c[1] - r * 1.1, c[0] + r, c[1] + r * 1.1], fill=(170, 104, 52))
        elif kind == 'bb':
            if dep < 2.5:
                continue
            c = cam(obj); r = max(0.037 * cam.f / dep, 6)
            d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(246, 244, 236), outline=(220, 70, 60), width=2)
        elif kind == 'bk':
            if dep < 3.0:
                continue
            c = cam(obj); r = max(0.12 * cam.f / dep, 7)
            d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(232, 118, 44), outline=(120, 52, 20), width=2)
            d.line([(c[0] - r, c[1]), (c[0] + r, c[1])], fill=(120, 52, 20), width=2)
            d.line([(c[0], c[1] - r), (c[0], c[1] + r)], fill=(120, 52, 20), width=2)
        elif kind == 'poly':
            pts, fill, outline, w = obj
            q = [tuple(cam(p)) for p in pts]
            if fill is not None:
                d.polygon(q, fill=fill)
            if outline is not None:
                d.line(q + [q[0]], fill=outline, width=w)
        elif kind == 'cone':
            c0 = cam(obj); top = cam(obj + np.array([0, 0, 0.55])); r = 0.16 * cam.f / dep
            d.polygon([(c0[0] - r, c0[1]), (c0[0] + r, c0[1]), (top[0], top[1])], fill=CONE)
    if sight and cam.kind == 'side':
        h = J['head']; c0 = cam(h + 0.12 * J['look']); c1 = cam(h + 1.1 * J['look'])
        n = 7
        for i in range(n):
            if i % 2 == 0:
                p0 = c0 + (c1 - c0) * i / n; p1 = c0 + (c1 - c0) * (i + 1) / n
                d.line([tuple(p0), tuple(p1)], fill=SIGHT, width=4)
    return im


# OpenPose 18점 + 발(끝·뒤꿈치)
OP = ['nose', 'neck', 'rsho', 'relb', 'rwri', 'lsho', 'lelb', 'lwri', 'rhip', 'rkne', 'rank', 'lhip', 'lkne', 'lank', 'reye', 'leye', 'rear', 'lear']
LIMBS = [(1, 2), (1, 5), (2, 3), (3, 4), (5, 6), (6, 7), (1, 8), (8, 9), (9, 10), (1, 11), (11, 12), (12, 13), (1, 0), (0, 14), (14, 16), (0, 15), (15, 17)]
COLORS = [(255, 0, 0), (255, 85, 0), (255, 170, 0), (255, 255, 0), (170, 255, 0), (85, 255, 0), (0, 255, 0), (0, 255, 85), (0, 255, 170), (0, 255, 255), (0, 170, 255), (0, 85, 255), (0, 0, 255), (85, 0, 255), (170, 0, 255), (255, 0, 255), (255, 0, 170), (255, 0, 85)]


def _ell(a, b, w):
    c = (a + b) / 2; L = np.linalg.norm(b - a) / 2; ang = math.atan2(b[1] - a[1], b[0] - a[0]); out = []
    for k in range(0, 360, 12):
        r = math.radians(k); x, y = L * math.cos(r), w * math.sin(r)
        out.append((c[0] + x * math.cos(ang) - y * math.sin(ang), c[1] + x * math.sin(ang) + y * math.cos(ang)))
    return out


def pose_frame(J, cam):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    P = [cam(J[k]) for k in OP]
    def blend(poly, col):
        lay = Image.new('RGBA', im.size, (0, 0, 0, 0)); ImageDraw.Draw(lay).polygon(poly, fill=col + (153,)); im.alpha_composite(lay)
    for i, (a, b) in enumerate(LIMBS):
        blend(_ell(P[a], P[b], 6), COLORS[i])
    for s, col in (('r', (0, 255, 255)), ('l', (0, 85, 255))):
        for k in ('toe', 'heel'):
            blend(_ell(cam(J[s + 'ank']), cam(J[s + k]), 5), col)
    d = ImageDraw.Draw(im)
    for i, (x, y) in enumerate(P):
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=COLORS[i])
    return im.convert('RGB')


def smooth_elbows(params, n=None, thr=6.0, sigma=2.5):
    """팔꿈치가 팔(어깨-손목) 축을 중심으로 몇 프레임 만에 휙 도는 곳만 골라 부드럽게 돌린다.
    손목·어깨·뼈 길이는 그대로, 팔꿈치의 '돌림 각'만 시간에 따라 다듬는다."""
    from scipy.ndimage import gaussian_filter1d, maximum_filter1d
    n = n or int(FPS * DUR)
    Js = [body(params(i / FPS)) for i in range(n)]
    fix = {}
    for side in 'rl':
        S = np.array([J[side + 'sho'] for J in Js]); W = np.array([J[side + 'wri'] for J in Js]); E = np.array([J[side + 'elb'] for J in Js])
        U = W - S; U /= np.linalg.norm(U, axis=1, keepdims=True)
        r = np.array([0, 0, -1.0]); phi = []; C = []; H = []; R = []
        for i in range(n):
            u = U[i]; r = r - (r @ u) * u
            if np.linalg.norm(r) < 1e-6:
                r = np.array([1.0, 0, 0]) - u[0] * u
            r /= np.linalg.norm(r); q = np.cross(u, r)
            v = E[i] - S[i]; c = S[i] + (v @ u) * u; w = E[i] - c
            phi.append(math.atan2(w @ q, w @ r)); C.append(c); H.append(np.linalg.norm(w)); R.append((r.copy(), q))
        phi = np.unwrap(np.array(phi))
        sp = np.degrees(np.abs(np.gradient(phi)))
        wgt = np.clip((sp - thr) / 8.0, 0, 1)
        wgt = gaussian_filter1d(maximum_filter1d(wgt, 13), 3); wgt = np.clip(wgt * 1.5, 0, 1)
        sm = gaussian_filter1d(phi, sigma * 2)
        ph2 = (1 - wgt) * phi + wgt * sm
        fix[side] = [C[i] + H[i] * (math.cos(ph2[i]) * R[i][0] + math.sin(ph2[i]) * R[i][1]) for i in range(n)]

    def P(t):
        p = dict(params(t)); i = min(max(int(round(t * FPS)), 0), n - 1)
        p['_elb'] = {s_: fix[s_][i] for s_ in 'rl'}
        return p
    return P


def render(name, params, cams, ball=lambda t: None, cones=(), ground_marks=None, sight=False, out=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'), props=None):
    n = int(FPS * DUR)
    for view, cam in cams.items():
        fd, pdir = f'{out}/{name}/{view}', f'{out}/{name}/{view}_pose'
        os.makedirs(fd, exist_ok=True); os.makedirs(pdir, exist_ok=True)
        for i in range(n):
            t = i / FPS; cam.at(t); J = body(params(t))
            b = ball(t); b = None if b is None else np.array(b, float)
            gm = ground_marks(t) if callable(ground_marks) else ground_marks
            pr = props(t, J) if props else ()
            line_frame(J, cam, b, [np.array(c, float) for c in cones], gm, sight, pr).save(f'{fd}/f{i:04d}.png')
            if i % 2 == 0:  # 뼈대 영상은 30fps
                pose_frame(J, cam).save(f'{pdir}/f{i // 2:04d}.png')
    return n
