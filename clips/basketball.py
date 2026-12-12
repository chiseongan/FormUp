"""농구 5개 기술 시범 동작 (오른손잡이). python3 basketball.py [이름...]

좌표: x = 림(목표) 방향, y = 왼쪽, z = 위. 단위 m. 공 반지름 0.12.
손은 '공 기준 위치'와 '어깨 기준 위치(팔로스루)'를 섞어서 정한다.
"""
import math, sys
import numpy as np
from scipy.interpolate import PchipInterpolator
from engine import keyframes, body, Cam, render

G = np.array([0, 0, -9.8]); BR = 0.12


def unit(v):
    v = np.asarray(v, float); return v / np.linalg.norm(v)


class Track:
    def __init__(self, pts):
        pts = sorted(pts, key=lambda a: a[0])
        self.t0, self.t1 = pts[0][0], pts[-1][0]
        self.f = PchipInterpolator([a[0] for a in pts], np.array([np.atleast_1d(a[1]) for a in pts], float), axis=0)
        self.scalar = np.ndim(pts[0][1]) == 0

    def __call__(self, t):
        v = self.f(min(max(t, self.t0), self.t1)); return float(v[0]) if self.scalar else v


def piecewise(events):
    """[(t, pos)] 사이를 직선으로 잇는다 (드리블 공)."""
    ev = sorted(events, key=lambda e: e[0])
    def at(t):
        if t <= ev[0][0]:
            return np.array(ev[0][1], float)
        for (ta, a), (tb, b) in zip(ev, ev[1:]):
            if ta <= t <= tb:
                u = (t - ta) / (tb - ta); return np.array(a, float) + (np.array(b, float) - np.array(a, float)) * u
        return np.array(ev[-1][1], float)
    return at


def make_params(kf, ball, roff, loff, rfol, lfol, wr, wl, reh=None, leh=None, rplane=None, planek=None, rel=None):
    """kf: 몸 키프레임. ball(t): 공 중심. roff/loff: 공 기준 손목 위치. rfol/lfol: 어깨 기준 손목 위치. wr/wl: 어깨 기준 비율."""
    cache = {}

    def P(t):
        p = kf(t); J = body(p)
        b = ball(t)
        if rel is not None and t > rel and 'J' not in cache:   # 공을 놓은 순간의 손 자리(어깨 기준)를 기억
            cache['J'] = body(kf(rel)); cache['b'] = ball(rel)
        for side, off, fol, w in (('r', roff, rfol, wr), ('l', loff, lfol, wl)):
            k = w(t); hb = b + off(t); hs = J[side + 'sho'] + fol(t)
            if rel is not None and t > rel:   # 공이 떠난 뒤엔 공을 따라가지 않고 그 자리에서 팔로스루로
                hb = J[side + 'sho'] + (cache['b'] + off(rel) - cache['J'][side + 'sho'])
            p[side + 'w'] = tuple((1 - k) * hb + k * hs); p[side + 'wk'] = 1
        if reh:
            p['reh'] = tuple(reh(t))
        if rplane is not None:
            p['rplane'] = rplane; p['rplaneb'] = 1.0
            if planek is not None:
                p['rplanek'] = planek(t)
        if leh:
            p['leh'] = tuple(leh(t))
        return p
    return P


def smooth(x):
    x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)


def arc_off(a, b, k):
    """어깨 기준 손목 위치 a→b를 직선이 아니라 호로 잇는다(어깨를 관통하지 않게). 방향은 slerp, 길이는 선형."""
    a, b = np.asarray(a, float), np.asarray(b, float); la, lb = np.linalg.norm(a), np.linalg.norm(b)
    ua, ub = a / la, b / lb; om = math.acos(min(max(float(ua @ ub), -1), 1))
    if om < 1e-4:
        d = ua
    else:
        d = (math.sin((1 - k) * om) * ua + math.sin(k * om) * ub) / math.sin(om)
    return d * ((1 - k) * la + k * lb)


def lower_arms(p, t, t0, dur, downs=(('r', (0.05, -0.06, -0.52)), ('l', (0.05, 0.06, -0.52)))):
    """t0부터 dur 동안 팔을 몸 옆으로 내린다. 현재 손목(어깨 기준)에서 호를 그리며."""
    if t <= t0:
        return p
    J = body(p); k = smooth((t - t0) / dur)
    for s_, v in downs:
        cur = np.array(p[s_ + 'w']) - J[s_ + 'sho']
        p[s_ + 'w'] = tuple(J[s_ + 'sho'] + arc_off(cur, v, k))
        # 팔이 내려오면 팔꿈치는 뒤쪽으로 접히게 (힌트가 팔 방향과 겹쳐 튀지 않게 함께 돌린다)
        h0 = np.array(p.get(s_ + 'eh', (0.2, 0, -1.0)), float); h0 /= np.linalg.norm(h0)
        h1 = np.array((-1.0, 0.3 if s_ == 'l' else -0.3, 0.2)); h1 /= np.linalg.norm(h1)
        p[s_ + 'eh'] = tuple(arc_off(h0, h1, k))
    return p


def flight(p0, v, dt):
    return np.asarray(p0, float) + np.asarray(v, float) * dt + 0.5 * G * dt * dt


# ── 드리블 공통: 손이 닿는 순간(시각, 손, 위치) 목록. 두 번 닿는 사이에 바닥을 한 번 찍는다.
# 공: 손에서는 속도 0으로 부드럽게 멈췄다가(손이 받아서 누름) 바닥에서 튄다.
# 손: 공 위에 얹혀 같이 내려가며 밀어 주고 → 팔을 다 편 뒤 → 천천히 다시 접혀 올라와 공을 맞는다.
HAND_UP = 0.13   # 공 중심에서 손목까지


def _cycle(events, t):
    """t가 속한 구간 (k, u, T). 처음/끝 밖이면 k=-1 또는 마지막."""
    if t <= events[0][0]:
        return 0, 0.0, None
    for k, ((ta, *_), (tb, *_)) in enumerate(zip(events, events[1:])):
        if ta <= t <= tb:
            return k, (t - ta) / (tb - ta), tb - ta
    return len(events) - 1, 0.0, None


def dribble_track(events, floor_of):
    def ball(t):
        k, u, T = _cycle(events, t)
        if T is None:
            return np.array(events[k][2], float)
        (ta, ha, pa), (tb, hb, pb) = events[k], events[k + 1]
        pa, pb, f = np.array(pa, float), np.array(pb, float), np.array(floor_of(ha, hb, pa, pb), float)
        if u < 0.5:
            xy = pa + (f - pa) * (1 - math.cos(math.pi * u))          # 위에서 출발 속도 0
            z = f[2] + (pa[2] - f[2]) * math.cos(math.pi * u)
        else:
            xy = f + (pb - f) * math.sin(math.pi * (u - 0.5))
            z = f[2] - (pb[2] - f[2]) * math.cos(math.pi * u)
        return np.array([xy[0], xy[1], z])
    return ball


def hand_states(events, t, floor_of, D):
    """손마다 (드리블 비중 a, 드리블 손목 위치). a=0이면 공 보호 자세."""
    out = {'l': (0.0, None), 'r': (0.0, None)}
    k, u, T = _cycle(events, t)
    top = lambda pos: np.array(pos, float) + np.array([-0.03, 0, HAND_UP])
    if T is None:
        out[events[k][1]] = (1.0, top(events[k][2])); return out
    (ta, ha, pa), (tb, hb, pb) = events[k], events[k + 1]
    f = np.array(floor_of(ha, hb, pa, pb), float)
    dip = lambda v: D * math.sin(math.pi * v) ** 2      # 손이 내려가는 깊이 (공보다 늘 위)
    fwd = np.array([0.04, 0, 0])
    if ha == hb:
        p = top(pa) + (top(pb) - top(pa)) * u + fwd * math.sin(math.pi * u) ** 2 - np.array([0, 0, dip(u)])
        out[ha] = (1.0, p)
    else:
        us = min(u, 0.5); ps = top(pa) + 0.25 * (f - np.array(pa, float)) * np.array([1, 1, 0]) * math.sin(math.pi * us) ** 2 \
            + fwd * math.sin(math.pi * us) ** 2 - np.array([0, 0, dip(us)])
        ur = max(u, 0.5); pr = top(pb) + fwd * math.sin(math.pi * ur) ** 2 - np.array([0, 0, dip(ur)])
        out[ha] = (1 - smooth((u - 0.25) / 0.40), ps)
        out[hb] = (smooth((u - 0.35) / 0.45), pr)
    return out


def dribble_params(kf, events, floor_of, guard, D):
    def P(t):
        p = kf(t); J = body(p); st = hand_states(events, t, floor_of, D)
        for s_ in 'lr':
            a, pos = st[s_]
            g = J[s_ + 'sho'] + np.array(guard[s_])
            w = g if pos is None else a * pos + (1 - a) * g
            p[s_ + 'w'], p[s_ + 'wk'] = tuple(w), 1
        p['reh'], p['leh'] = (-0.2, -1, -0.5), (-0.2, 1, -0.5)
        p['_act'] = st['l'][0] - st['r'][0]
        return p
    return P


# 손 위치(공 기준)
R_UNDER, L_SIDE = (-0.07, -0.02, -0.14), (-0.03, 0.14, -0.05)        # 슛: 오른손은 공 아래, 왼손은 옆에서 받침
R_HOLD, L_HOLD = (-0.07, -0.13, -0.03), (-0.07, 0.13, -0.03)          # 두 손으로 잡기(엄지가 뒤)
UPFWD = 0.56 * unit((0.35, 0.03, 0.94))                               # 릴리스 후 팔을 위·앞으로 뻗은 자리(어깨 기준)

# ── 자유투: 발끝은 림, 오른발 반 발 앞 → 무릎 굽혀 리듬 → 셋 포인트(팔꿈치 림 쪽, 공은 이마 위) → 1.95초 릴리스 → 팔로스루 유지
FT_REL = 1.95
FT_KF = keyframes([
    dict(t=0.00, pel=(0.0, 0.02, 0.92), la=(0.02, 0.17, 0.08), ra=(0.10, -0.14, 0.08), lf=0.04, gaze=0.0),
    dict(t=0.80),
    dict(t=1.20, pel=(-0.01, 0.02, 0.82), lf=0.10),
    dict(t=1.60, pel=(0.0, 0.02, 0.86), lf=0.05),
    dict(t=1.95, pel=(0.03, 0.02, 0.93), lf=0.03, lpit=12, rpit=12, la=(0.02, 0.17, 0.10), ra=(0.10, -0.14, 0.10)),
    dict(t=2.30, pel=(0.03, 0.02, 0.92), lpit=0, rpit=0, la=(0.02, 0.17, 0.08), ra=(0.10, -0.14, 0.08)),
    dict(t=5.00),
])
_ft_hold = Track([(0, (0.25, -0.02, 1.05)), (0.8, (0.25, -0.02, 1.05)), (1.2, (0.24, -0.06, 0.86)), (1.42, (0.44, -0.13, 1.40)), (1.6, (0.34, -0.13, 1.84)), (FT_REL, (0.25, -0.14, 2.12))])
FT_V = np.array([4.4, 0.08, 5.6])


def ft_ball(t):
    return _ft_hold(t) if t <= FT_REL else flight(_ft_hold(FT_REL), FT_V, t - FT_REL)


FREE = make_params(FT_KF, ft_ball,
                   Track([(0, R_HOLD), (1.2, R_HOLD), (1.5, R_UNDER), (5, R_UNDER)]),
                   Track([(0, L_HOLD), (1.2, L_HOLD), (1.5, L_SIDE), (5, L_SIDE)]),
                   Track([(0, UPFWD), (5, UPFWD)]), Track([(0, (0.20, -0.04, 0.36)), (2.6, (0.20, -0.04, 0.36)), (3.4, (0.05, 0.06, -0.52)), (5, (0.05, 0.06, -0.52))]),
                   Track([(0, 0.0), (FT_REL, 0.0), (FT_REL + 0.015, 1.0), (2.9, 1.0), (3.6, 1.0), (5, 1.0)]),
                   Track([(0, 0.0), (1.6, 0.0), (FT_REL, 1.0), (5, 1.0)]),
                   reh=Track([(0, (0.2, -0.6, -1)), (1.3, (0.5, 0, -1)), (5, (0.5, 0, -1))]),
                   leh=Track([(0, (0.2, 0.6, -1)), (1.3, (0, 1, -0.4)), (5, (0, 1, -0.6))]), rplane=(0, 1, 0))
# 팔로스루 뒤 팔을 내리기 (3.0초~)
_FREE0 = FREE


def FREE(t):
    p = _FREE0(t)
    if t > 2.9:
        J = body(p); k = min((t - 2.9) / 0.7, 1); k = k * k * (3 - 2 * k)
        down = J['rsho'] + np.array([0.05, -0.06, -0.52])
        p['rw'] = tuple((1 - k) * np.array(p['rw']) + k * down)
    return p


# ── 원핸드 점프슛: 준비 → 무릎 굽혀 → 무릎 펴며 점프와 함께 공 올리기 → 셋 포인트(팔꿈치 90°) → 1.45초 점프 꼭대기 릴리스 → 팔로스루 유지, 제자리 착지
JS_REL = 1.45
JS_KF = keyframes([
    dict(t=0.00, pel=(0.0, 0.02, 0.90), la=(0.02, 0.17, 0.08), ra=(0.08, -0.15, 0.08), lf=0.05, gaze=0.0),
    dict(t=0.50),
    dict(t=0.95, pel=(0.0, 0.02, 0.78), lf=0.10),
    dict(t=1.12, pel=(0.01, 0.02, 0.95), lf=0.05, lpit=0, rpit=0),
    dict(t=1.25, pel=(0.02, 0.02, 1.08), la=(0.03, 0.17, 0.18), ra=(0.09, -0.15, 0.18), lpit=-35, rpit=-35),
    dict(t=1.45, pel=(0.02, 0.02, 1.17), la=(0.03, 0.17, 0.30), ra=(0.09, -0.15, 0.30)),
    dict(t=1.62, pel=(0.03, 0.02, 1.08), la=(0.04, 0.17, 0.20), ra=(0.10, -0.15, 0.20)),
    dict(t=1.78, pel=(0.03, 0.02, 0.90), la=(0.04, 0.17, 0.08), ra=(0.10, -0.15, 0.08), lpit=0, rpit=0),
    dict(t=1.95, pel=(0.03, 0.02, 0.83), lf=0.08),
    dict(t=2.40, pel=(0.03, 0.02, 0.90), lf=0.04),
    dict(t=5.00),
])
_js_hold = Track([(0, (0.30, -0.02, 1.00)), (0.5, (0.30, -0.02, 1.00)), (0.95, (0.27, -0.08, 0.92)), (1.15, (0.42, -0.13, 1.48)),
                  (1.32, (0.34, -0.13, 2.10)), (JS_REL, (0.26, -0.14, 2.36))])
JS_V = np.array([4.2, 0.08, 5.0])


def js_ball(t):
    return _js_hold(t) if t <= JS_REL else flight(_js_hold(JS_REL), JS_V, t - JS_REL)


_JUMP0 = make_params(JS_KF, js_ball,
                     Track([(0, R_HOLD), (0.8, R_HOLD), (1.05, R_UNDER), (5, R_UNDER)]),
                     Track([(0, L_HOLD), (0.8, L_HOLD), (1.05, L_SIDE), (5, L_SIDE)]),
                     Track([(0, UPFWD), (5, UPFWD)]), Track([(0, (0.20, -0.04, 0.36)), (5, (0.20, -0.04, 0.36))]),
                     Track([(0, 0.0), (5, 0.0)]),
                     Track([(0, 0.0), (1.22, 0.0), (1.50, 1.0), (5, 1.0)]),
                     reh=Track([(0, (0.2, -0.6, -1)), (1.0, (0.5, 0, -1)), (5, (0.5, 0, -1))]),
                     leh=Track([(0, (0.2, 0.6, -1)), (1.0, (0, 1, -0.4)), (5, (0, 1, -0.6))]), rplane=(0, 1, 0),
                     planek=lambda t: 1 - smooth((t - 2.75) / 0.35))
JS_FOL = 0.16   # 릴리스 뒤 손목이 공을 떠나 팔로스루 자리로 가는 시간


def JUMP(t):
    p = _JUMP0(t)
    if t > JS_REL:   # 릴리스 순간 손 위치(어깨 기준)에서 위·앞 팔로스루 자리로 부드럽게
        pr = _JUMP0(JS_REL); off0 = np.array(pr['rw']) - body(pr)['rsho']
        J = body(p); k = smooth((t - JS_REL) / JS_FOL)
        # 처음엔 공을 따라 밀어주는 속도를 이어받도록 k를 살짝 앞당긴다
        p['rw'] = tuple(J['rsho'] + (1 - k) * off0 + k * UPFWD)
    return lower_arms(p, t, 2.6, 0.75)


# ── 체스트 패스: 엄지가 뒤로 오게 가슴 앞 → 팔꿈치는 몸 옆 → 한 발 내딛으며 → 1.55초 팔을 끝까지 밀어 패스 → 엄지가 아래로
CP_REL = 1.55
CP_KF = keyframes([
    dict(t=0.00, pel=(-0.05, 0.0, 0.86), la=(-0.03, 0.18, 0.08), ra=(-0.08, -0.18, 0.08), lf=0.06, gaze=0.0),
    dict(t=1.10),
    dict(t=1.30, la=(0.15, 0.18, 0.14)),
    dict(t=1.50, pel=(0.10, 0.02, 0.85), lf=0.10, la=(0.35, 0.18, 0.08)),
    dict(t=1.80, pel=(0.14, 0.02, 0.86), lf=0.12),
    dict(t=2.60),
    dict(t=3.20, pel=(0.10, 0.02, 0.88), lf=0.06),
    dict(t=5.00),
])
_cp_hold = Track([(0, (0.24, 0.0, 1.16)), (1.10, (0.24, 0.0, 1.16)), (1.30, (0.22, 0.0, 1.16)), (CP_REL, (0.74, 0.0, 1.22))])
CP_V = np.array([9.0, 0.0, 0.5])


def cp_ball(t):
    return _cp_hold(t) if t <= CP_REL else flight(_cp_hold(CP_REL), CP_V, t - CP_REL)


CHEST = make_params(CP_KF, cp_ball,
                    Track([(0, R_HOLD), (5, R_HOLD)]), Track([(0, L_HOLD), (5, L_HOLD)]),
                    Track([(0, (0.52, 0.05, -0.12)), (2.6, (0.52, 0.05, -0.12)), (3.3, (0.05, -0.06, -0.52)), (5, (0.05, -0.06, -0.52))]),
                    Track([(0, (0.52, -0.05, -0.12)), (2.6, (0.52, -0.05, -0.12)), (3.3, (0.05, 0.06, -0.52)), (5, (0.05, 0.06, -0.52))]),
                    Track([(0, 0.0), (CP_REL, 0.0), (CP_REL + 0.12, 1.0), (5, 1.0)]),
                    Track([(0, 0.0), (CP_REL, 0.0), (CP_REL + 0.12, 1.0), (5, 1.0)]),
                    reh=Track([(0, (0, -0.25, -1)), (1.3, (0, -0.25, -1)), (1.55, (0, -0.6, -0.6)), (5, (0, -0.6, -0.6))]),
                    leh=Track([(0, (0, 0.25, -1)), (1.3, (0, 0.25, -1)), (1.55, (0, 0.6, -0.6)), (5, (0, 0.6, -0.6))]), rel=CP_REL)


# ── 레이업(오른손, 오른쪽에서): 드리블로 접근 → 두 손으로 모으며 오른발 '하나' → 왼발 '둘'로 뛰며 오른 무릎 위로 → 1.70초 가장 높은 곳에서 손끝으로 백보드 → 두 발 착지
RIM = np.array([1.95, 0.27, 3.05]); BOARD_X = 2.33   # 링 바로 옆(오른쪽)에서 뛰어올라 올려놓도록   # 골대 바로 밑까지 파고들어 올려놓도록 가깝게
LU_REL = 1.70
LU_KF = keyframes([
    dict(t=0.00, pel=(-1.20, 0.0, 0.90), lf=0.10, la=(-1.05, 0.12, 0.08), ra=(-1.35, -0.12, 0.10), rpit=20, gaze=0.3),
    dict(t=0.18, ra=(-0.95, -0.12, 0.20), rpit=-10),
    dict(t=0.35, pel=(-0.72, 0.0, 0.88), ra=(-0.60, -0.12, 0.08), rpit=0, la=(-1.05, 0.12, 0.10), lpit=20),
    dict(t=0.53, la=(-0.40, 0.12, 0.20), lpit=-10),
    dict(t=0.70, pel=(-0.25, 0.0, 0.88), la=(-0.12, 0.12, 0.08), lpit=0, ra=(-0.60, -0.12, 0.10), rpit=20),
    dict(t=0.86, ra=(-0.05, -0.12, 0.22), rpit=-10),
    dict(t=1.00, pel=(0.18, 0.0, 0.86), lf=0.12, ra=(0.30, -0.12, 0.08), rpit=0, la=(-0.12, 0.12, 0.12), lpit=20, gaze=0.0),
    dict(t=1.18, la=(0.55, 0.12, 0.24), lpit=-10),
    dict(t=1.35, pel=(0.82, 0.0, 0.84), lf=0.08, la=(1.00, 0.12, 0.08), lpit=0, ra=(0.45, -0.12, 0.16), rpit=25),
    dict(t=1.55, pel=(1.30, 0.0, 1.28), lf=0.02, ra=(1.32, -0.10, 0.75), rpit=-20, la=(1.10, 0.12, 0.35), lpit=-40),
    dict(t=1.70, pel=(1.55, 0.0, 1.42), ra=(1.55, -0.10, 0.88), la=(1.35, 0.12, 0.52)),
    dict(t=1.88, pel=(1.75, 0.0, 1.22), ra=(1.78, -0.12, 0.45), la=(1.62, 0.12, 0.35)),
    dict(t=2.05, pel=(1.90, 0.0, 0.86), lf=0.10, ra=(1.97, -0.14, 0.08), rpit=0, la=(1.92, 0.14, 0.08), lpit=0),
    dict(t=2.40, pel=(1.90, 0.0, 0.92), lf=0.04, gaze=0.0),
    dict(t=5.00),
])
_lu_ev = [(0.00, 'r', (-1.02, -0.30, 0.85)), (0.40, 'r', (-0.58, -0.30, 0.85)), (0.80, 'r', (-0.05, -0.28, 0.85))]
_lu_floor = lambda ha, hb, pa, pb: tuple(np.array(pa) + 0.45 * (np.array(pb) - np.array(pa)) * np.array([1, 1, 0]) + np.array([0, -0.02, 0]))[:2] + (BR,)
_lu_drib = dribble_track(_lu_ev, _lu_floor)
# 모으기 이후: 팔을 거의 편 채 어깨를 축으로 앞-아래에서 위로 들어 올린다(팔꿈치로 미는 슛 동작 없이). 끝에서 손끝으로 톡.
LU_ARC0 = 1.30


def _lu_sho(t):
    return body(LU_KF(t))['rsho']


def _lu_arc(t):
    k = (t - LU_ARC0) / (LU_REL - LU_ARC0)
    e = 1 - (1 - k) ** 2 * (1 - 0.0 * k)                 # 끝으로 갈수록 천천히(가볍게 얹어 놓는 느낌)
    k2 = smooth(k)
    th = math.radians(-12 + (74 + 12) * (0.35 * k2 + 0.65 * e))
    L = 0.50 + 0.06 * k2                                   # 거의 편 팔 (위팔+아래팔 0.58)
    hand = _lu_sho(t) + np.array([L * math.cos(th), 0.10 - 0.08 * k2, L * math.sin(th)])
    return hand - np.array(R_UNDER)                         # 공은 손바닥 위


_lu_hold = Track([(0.80, (-0.05, -0.28, 0.85)), (1.00, (0.42, -0.05, 1.12)), (1.15, (0.80, -0.03, 1.22)), (LU_ARC0, tuple(_lu_arc(LU_ARC0)))])
_B_HIT = np.array([BOARD_X - BR, RIM[1] - 0.12, 3.26])


def lu_ball(t):
    if t <= 0.80:
        return _lu_drib(t)
    if t <= LU_ARC0:
        return _lu_hold(t)
    if t <= LU_REL:
        return _lu_arc(t)
    if t <= 2.10:                       # 백보드 네모 칸으로
        u = (t - LU_REL) / (2.10 - LU_REL); a = _lu_arc(LU_REL); d = _B_HIT - a
        fx = 1 - math.cos(math.pi * u / 2); fz = math.sin(math.pi * u / 2)   # 먼저 위로 뜨고 나서 백보드 쪽으로 (림 아래를 지나지 않게)
        return a + np.array([d[0] * fx, d[1] * fx, d[2] * fz + 0.18 * math.sin(math.pi * u)])
    if t <= 2.30:                       # 백보드 맞고 림 안으로
        u = (t - 2.10) / 0.20; return _B_HIT + (RIM - _B_HIT) * u
    if t <= 2.70:                       # 그물을 지나 바닥으로
        u = (t - 2.30) / 0.40; return RIM + (np.array([RIM[0], RIM[1], BR]) - RIM) * (u * u)
    dt = t - 2.70; h = max(0.0, 1.0 * dt - 4.9 * dt * dt * 0.6) if dt < 0.5 else 0.0
    return np.array([RIM[0] + 0.25 * min(dt, 1.0), RIM[1] + 0.2 * min(dt, 1.0), BR + h])


def _lu_rfol(t):
    return np.array((0.16, -0.02, 0.54))


LAYUP0 = make_params(LU_KF, lu_ball,
                     Track([(0, (-0.03, -0.01, 0.13)), (0.8, (-0.03, -0.01, 0.13)), (1.0, R_HOLD), (1.15, R_HOLD), (LU_ARC0, R_UNDER), (5, R_UNDER)]),
                     Track([(0, L_HOLD), (0.9, L_HOLD), (1.0, L_HOLD), (1.30, L_HOLD), (1.45, L_SIDE), (5, L_SIDE)]),
                     Track([(0, (0.17, -0.02, 0.53)), (5, (0.17, -0.02, 0.53))]),
                     Track([(0, (0.20, 0.12, -0.40)), (5, (0.20, 0.12, -0.40))]),
                     Track([(0, 0.0), (LU_REL, 0.0), (LU_REL + 0.14, 1.0), (5, 1.0)]),
                     Track([(0, 1.0), (0.80, 1.0), (1.00, 0.0), (1.32, 0.0), (1.56, 1.0), (5, 1.0)]),
                     reh=Track([(0, (0, -1, -0.5)), (1.0, (0, -0.6, -1)), (1.3, (0.1, -0.6, -1)), (5, (0.3, -0.5, -1))]),
                     leh=Track([(0, (0, 1, -0.5)), (5, (0, 1, -0.5))]), rel=LU_REL)


def LAYUP(t):
    p = LAYUP0(t)
    if t <= 0.8:   # 드리블 중 오른손은 공 위
        p['rw'] = tuple(hand_states(_lu_ev, t, _lu_floor, 0.08)['r'][1])
    return lower_arms(p, t, 2.3, 0.7)


def hoop_props():
    ring = [RIM + 0.23 * np.array([math.cos(a), math.sin(a), 0]) for a in np.linspace(0, 2 * math.pi, 20, endpoint=False)]
    y0 = RIM[1]
    board = [np.array(v) for v in ((BOARD_X, y0 - 0.9, 2.90), (BOARD_X, y0 + 0.9, 2.90), (BOARD_X, y0 + 0.9, 3.95), (BOARD_X, y0 - 0.9, 3.95))]
    square = [np.array(v) for v in ((BOARD_X - 0.01, y0 - 0.30, 3.06), (BOARD_X - 0.01, y0 + 0.30, 3.06), (BOARD_X - 0.01, y0 + 0.30, 3.51), (BOARD_X - 0.01, y0 - 0.30, 3.51))]
    pole = [np.array(v) for v in ((BOARD_X + 0.05, -0.04, 0.0), (BOARD_X + 0.05, 0.04, 0.0), (BOARD_X + 0.05, 0.04, 2.90), (BOARD_X + 0.05, -0.04, 2.90))]
    return [('poly', board, None, (210, 220, 240), 4),   # 투명 백보드: 정면(골대 뒤)에서도 링과 공이 보이게
            ('poly', square, None, (210, 220, 240), 3), ('poly', ring, None, (240, 110, 40), 5)]


# ── 크로스오버: 낮게 오른손 드리블 → 1.35초 무릎 아래로 낮고 빠르게 왼손으로 → 어깨·발도 같이 방향 전환 → 오른팔로 공 보호하며 왼손 드리블
CO_KF = keyframes([
    dict(t=0.00, pel=(0.0, 0.0, 0.76), lf=0.14, la=(0.02, 0.26, 0.08), ra=(-0.05, -0.26, 0.08), gaze=0.0),
    dict(t=1.20),
    dict(t=1.40, pel=(0.0, -0.06, 0.74), ls=-0.04, ra=(0.05, -0.30, 0.08)),
    dict(t=1.62, pel=(0.05, 0.12, 0.74), yaw=20, ls=0.05, la=(0.10, 0.30, 0.10), lyaw=25),
    dict(t=1.85, pel=(0.20, 0.20, 0.75), yaw=30, ls=0.02, ra=(0.28, 0.02, 0.10), ryaw=25, la=(0.22, 0.40, 0.08)),
    dict(t=2.25, pel=(0.45, 0.32, 0.76), la=(0.58, 0.48, 0.08), ra=(0.28, 0.02, 0.08)),
    dict(t=2.65, pel=(0.68, 0.45, 0.76), ra=(0.78, 0.30, 0.08)),
    dict(t=3.05, pel=(0.90, 0.58, 0.76), la=(1.05, 0.70, 0.08)),
    dict(t=3.45, pel=(1.10, 0.70, 0.76), ra=(1.20, 0.50, 0.08)),
    dict(t=3.85, pel=(1.20, 0.76, 0.78), la=(1.38, 0.86, 0.08)),
    dict(t=5.00),
])
_co_events = [(0.00, (0.24, -0.34, 0.62)), (0.25, (0.30, -0.36, 0.12)), (0.50, (0.24, -0.34, 0.62)), (0.75, (0.30, -0.36, 0.12)),
              (1.00, (0.24, -0.34, 0.62)), (1.18, (0.30, -0.36, 0.12)), (1.35, (0.24, -0.34, 0.58)),
              (1.45, (0.32, 0.0, 0.12)), (1.58, (0.30, 0.34, 0.58))]
# 크로스 뒤 왼손 드리블 (몸과 함께 왼쪽 앞으로)
_t, _hand = 1.58, np.array([0.30, 0.34, 0.58])
for k in range(7):
    t_floor, t_hand = _t + 0.23, _t + 0.46
    shift = np.array([0.24, 0.13, 0.0]) * (k + 1) * 0.92
    _co_events += [(t_floor, tuple(np.array([0.36, 0.40, 0.12]) + shift * 0.96)), (t_hand, tuple(_hand + shift))]
    _t = t_hand
co_ball = piecewise(_co_events)


def CROSS(t):
    p = CO_KF(t); J = body(p); b = co_ball(t)
    right_active = t < 1.40; left_active = t > 1.50
    top = lambda s: np.array([b[0] - 0.03, b[1], max(b[2] + 0.13, 0.66)])
    guard_l = J['lsho'] + np.array([0.28, 0.05, -0.30]); guard_r = J['rsho'] + np.array([0.30, -0.02, -0.30])
    if right_active:
        rw, lw = top('r'), guard_l
    elif left_active:
        rw, lw = guard_r, top('l')
    else:
        u = (t - 1.40) / 0.10; rw = (1 - u) * top('r') + u * guard_r; lw = (1 - u) * guard_l + u * top('l')
    if 1.40 <= t <= 1.62:   # 넘길 때 두 손이 낮게 따라간다
        k = math.sin(math.pi * (t - 1.40) / 0.22) * 0.12
        rw = rw - np.array([0, 0, k])
    p['rw'], p['lw'], p['rwk'], p['lwk'] = tuple(rw), tuple(lw), 1, 1
    p['reh'], p['leh'] = (0.2, -1, -0.6), (0.2, 1, -0.6)
    return p


# ── 한 손 드리블: 무릎 굽혀 낮게 → 손가락 끝으로 눌러 주기 → 공은 몸 옆 조금 앞, 허리 아래 → 시선은 앞 → 왼팔로 공 보호
OD_KF = keyframes([
    dict(t=0.00, pel=(0.0, 0.0, 0.80), lf=0.12, la=(0.10, 0.22, 0.08), ra=(-0.08, -0.22, 0.08), gaze=0.0),
    dict(t=5.00),
])
_od_events = [(round(0.10 + 0.42 * k, 3), 'r', (0.24, -0.34, 0.80)) for k in range(12)]
_od_floor = lambda ha, hb, pa, pb: (0.30, -0.36, BR)
od_ball = dribble_track(_od_events, _od_floor)
ONEHAND0 = dribble_params(OD_KF, _od_events, _od_floor, {'l': (0.30, 0.02, -0.32), 'r': (0.25, -0.02, -0.35)}, 0.16)


def ONEHAND(t):
    p = ONEHAND0(t); p.pop('_act')
    k = -0.012 * math.sin(math.pi * (t - 0.10) / 0.42) ** 2 if t > 0.10 else 0.0   # 공을 누를 때 무릎이 살짝 같이 굽는다
    p['pel'] = (p['pel'][0], p['pel'][1], p['pel'][2] + k)
    return p


# ── 양 손 교차 드리블: 오른손 2번 → 교차 → 왼손 2번 → 교차 … 교차 4번
_cd_pat = list('rr' 'll' 'rr' 'll' 'rrrr')
_CD_DT = 0.36
_HAND = {'r': (0.22, -0.32, 0.72), 'l': (0.22, 0.32, 0.72)}
_cd_events = [(round(0.12 + _CD_DT * k, 3), h, _HAND[h]) for k, h in enumerate(_cd_pat)]
CD_CROSSES = [round((a[0] + b[0]) / 2, 3) for a, b in zip(_cd_events, _cd_events[1:]) if a[1] != b[1]]


def _cd_floor(ha, hb, pa, pb):
    if ha != hb:
        return (0.34, 0.0, BR)          # 교차: 몸 한가운데 앞, 무릎 아래 V자
    return (0.30, 0.36 if ha == 'l' else -0.36, BR)


cd_ball = dribble_track(_cd_events, _cd_floor)
CD_KF = keyframes([dict(t=0.00, pel=(0.0, 0.0, 0.77), lf=0.14, la=(0.03, 0.26, 0.08), ra=(0.03, -0.26, 0.08), gaze=0.0), dict(t=5.00)])
CROSSD0 = dribble_params(CD_KF, _cd_events, _cd_floor, {'l': (0.28, 0.06, -0.38), 'r': (0.28, -0.06, -0.38)}, 0.15)


def CROSSD(t):
    p = CROSSD0(t)
    s = 0.03 * p.pop('_act')   # 드리블하는 쪽으로 몸이 살짝 실린다 (손이 넘어가는 만큼 서서히)
    p['ls'] = s; p['pel'] = (p['pel'][0], s * 0.8, p['pel'][2])
    return p


def ball_prop(fn):
    return lambda t, J: [('bk', np.asarray(fn(t), float))]


SKILLS = {
    'jump_shot': dict(params=JUMP, props=ball_prop(js_ball),
                      cams=dict(side=Cam('side', 6, 3.4, (0.5, 0), zc=1.5, ycen=0.5), front=Cam('front', 9, 3.4, (0, 0.0), zc=1.5, ycen=0.5))),
    'free_throw': dict(params=FREE, props=ball_prop(ft_ball),
                       cams=dict(side=Cam('side', 6, 3.4, (0.5, 0), zc=1.5, ycen=0.5), front=Cam('front', 9, 3.4, (0, 0.0), zc=1.5, ycen=0.5))),
    'layup': dict(params=LAYUP, props=lambda t, J: hoop_props() + [('bk', lu_ball(t))],
                  cams=dict(side=Cam('side', 7, 4.8, (0.70, 0), zc=2.2, ycen=0.5), front=Cam(208, 8, 4.4, (0.95, 0.1), zc=2.15, ycen=0.5))),
    'one_hand_dribble': dict(params=ONEHAND, props=ball_prop(od_ball),
                             cams=dict(side=Cam('side', 6, 2.8, (0.15, 0)), front=Cam('front', 9, 2.8, (0, 0.0)))),
    'cross_dribble': dict(params=CROSSD, props=ball_prop(cd_ball),
                          cams=dict(side=Cam('side', 6, 2.8, (0.15, 0)), front=Cam('front', 9, 2.8, (0, 0.0)))),
    'chest_pass': dict(params=CHEST, props=ball_prop(cp_ball),
                       cams=dict(side=Cam('side', 6, 3.0, (0.4, 0)), front=Cam('front', 9, 2.8, (0, 0.0)))),
    'crossover': dict(params=CROSS, props=ball_prop(co_ball),
                      cams=dict(side=Cam('side', 6, 3.4, (0.6, 0.3)), front=Cam('front', 9, 3.2, (0, 0.35)))),
}

if __name__ == '__main__':
    for nm in sys.argv[1:] or list(SKILLS):
        s = SKILLS[nm]
        render(nm, s['params'], s['cams'], lambda t: None, (), None, False, props=s['props'])
        print('done', nm)
