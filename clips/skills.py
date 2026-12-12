"""축구 4개 기술의 시범 동작. python3 skills.py [이름...]"""
import math, sys
import numpy as np
from engine import keyframes, Cam, render, BALL_R

# ── 인스텝 킥: 비스듬히 두 걸음 → 디딤발 공 옆 한 뼘 → 다리 접기 → 발등 임팩트 2.3초 → 차는 발로 착지
INSTEP = keyframes([
    dict(t=0.00, pel=(-1.30, 0.62, 0.92), yaw=-22, la=(-1.27, 0.73, 0.08), lyaw=-22, ra=(-1.36, 0.52, 0.08), ryaw=-22),
    dict(t=0.35),
    dict(t=0.75, pel=(-0.95, 0.52, 0.91), la=(-1.18, 0.68, 0.11), lpit=15, ra=(-0.85, 0.40, 0.08), ryaw=-20, ab=0.3, sw=0.4),
    dict(t=1.05, pel=(-0.62, 0.44, 0.90), yaw=-12, la=(-0.62, 0.44, 0.22), lyaw=-8, lpit=0, ra=(-0.84, 0.40, 0.10), rpit=15, sw=-0.3, ab=0.5),
    # 디딤발 착지부터 몸 전체(하체 포함)가 디딤발 쪽으로 기울기 시작 → 임팩트에 약 30°
    dict(t=1.35, pel=(-0.22, 0.33, 0.89), yaw=-3, lf=0.06, roll=15, la=(-0.06, 0.22, 0.08), lyaw=0, ra=(-0.70, 0.24, 0.30), ryaw=-4, rpit=-20, rpoint=0.7, ab=0.8, sw=0),
    dict(t=1.80, pel=(-0.12, 0.48, 0.86), yaw=0, lf=0.08, roll=25, ra=(-0.55, 0.20, 0.52), ryaw=0, rpoint=1.0, ab=1.0),
    dict(t=2.30, pel=(-0.05, 0.54, 0.84), lf=0.10, roll=30, ra=(-0.07, 0.06, 0.29)),
    # 임팩트 직후 무릎을 쭉 펴서 다리 전체로 밀고 나간다
    dict(t=2.55, pel=(0.02, 0.49, 0.86), lf=0.08, roll=26, ra=(0.62, 0.24, 0.28)),
    dict(t=2.85, pel=(0.12, 0.40, 0.88), lf=0.04, roll=18, la=(-0.06, 0.22, 0.09), lpit=10, ra=(0.92, 0.20, 0.47)),
    dict(t=3.05, rpoint=0.8),
    dict(t=3.40, pel=(0.52, 0.12, 0.89), lf=0.08, roll=0, la=(0.15, 0.22, 0.16), lpit=0, ra=(0.76, 0.05, 0.08), rpit=0, rpoint=0, ab=0.6),
    dict(t=3.90, pel=(0.72, 0.14, 0.92), lf=0.03, la=(0.80, 0.24, 0.08), ab=0.2),
    dict(t=5.00),
])


def instep_ball(t):
    if t < 2.3:
        return (0, 0, BALL_R)
    dt = t - 2.3
    return (7.0 * dt - 0.6 * dt * dt, 0, max(BALL_R, BALL_R + 2.4 * dt - 4.9 * dt * dt))


# ── 인사이드 트래핑: 몸을 공 쪽으로 → 무릎 굽혀 낮게 → T자로 마중 → 2.4초 닿는 순간 발 빼기 → 발 앞에 멈춤
TRAP = keyframes([
    dict(t=0.00, pel=(-0.04, 0.10, 0.93), yaw=35, la=(-0.12, 0.22, 0.08), lyaw=35, ra=(0.04, 0.00, 0.08), ryaw=35),
    dict(t=0.30),
    dict(t=0.80, pel=(-0.02, 0.13, 0.92), yaw=0, la=(-0.04, 0.25, 0.08), lyaw=0, ra=(0.00, 0.02, 0.08), ryaw=0),
    dict(t=1.40, pel=(-0.02, 0.14, 0.86), lf=0.06, ab=0.3),
    dict(t=1.80, pel=(0.00, 0.14, 0.86), ra=(0.08, 0.01, 0.14), ryaw=-90, ab=0.6),
    dict(t=2.30, ra=(0.22, 0.00, 0.14)),
    dict(t=2.40, ra=(0.20, 0.00, 0.14)),
    dict(t=2.75, pel=(-0.02, 0.14, 0.86), ra=(0.03, 0.02, 0.13)),
    dict(t=3.20, pel=(-0.02, 0.13, 0.88), ra=(0.00, 0.03, 0.08), ryaw=-40, ab=0.3),
    dict(t=3.60, pel=(-0.02, 0.13, 0.92), lf=0.03, ra=(-0.02, 0.03, 0.08), ryaw=0, ab=0.1),
    dict(t=5.00),
])


def trap_ball(t):
    if t < 2.4:
        return (0.36 + 4.1 * ((2.4 - t) / 2.4) ** 1.25, 0, BALL_R)
    return (0.36 - 0.10 * (1 - math.exp(-(t - 2.4) / 0.12)), 0, BALL_R)


# ── 아웃사이드 드리블: 1.6m/s, 두 걸음(한 주기 5/7초)에 한 번 오른발 바깥쪽 터치. 5초에 7주기라 이음새 없이 반복
V, TC = 1.6, 5 / 7
OFF_R = 0.93 - 0.35 / TC  # 첫 터치 0.35초
TOUCH0 = 0.35


def px(t):
    return V * t - 0.3


def _foot(t, off, y, right):
    ph = (t / TC + off) % 1.0
    lead = 0.30
    if ph < 0.6:  # 디딤
        tl = t - ph * TC
        return np.array([px(tl) + lead, y, 0.08]), (0, 0)
    s = (ph - 0.6) / 0.4; tl0 = t - (ph - 0.0) * TC  # 이번 디딤 시작
    x0 = px(tl0) + lead; x1 = px(tl0 + TC) + lead
    e = s * s * (3 - 2 * s)
    z = 0.08 + 0.12 * math.sin(math.pi * s)
    yaw, pit = 0.0, -20 * math.sin(math.pi * s)
    if right:
        k = max(0.0, (s - 0.45) / 0.55)
        k = math.sin(math.pi * min(k, 1.0)) if s < 1 else 0
        yaw, pit = 22 * k, pit - 15 * k  # 발끝을 안으로 돌리고 내려 새끼발가락 쪽으로 민다
        z = 0.08 + 0.10 * math.sin(math.pi * s)
    return np.array([x0 + (x1 - x0) * e, y, z]), (yaw, pit)


def touch_k(t):
    return math.floor((t - TOUCH0) / TC)


def dribble_ball(t):
    k = touch_k(t); tk = TOUCH0 + k * TC; dt = t - tk
    ra, _ = _foot(TOUCH0, OFF_R, -0.10, True)
    x0 = ra[0] + 0.24 + k * V * TC
    v0, v1 = 2 * V - 1.0, 1.0
    return (x0 + v0 * dt - (v0 - v1) / (2 * TC) * dt * dt, -0.10, BALL_R)


def DRIBBLE(t):
    ra, (ry, rp) = _foot(t, OFF_R, -0.10, True)
    la, (ly, lp) = _foot(t, OFF_R + 0.5, 0.10, False)
    k = touch_k(t); near = min(abs(t - (TOUCH0 + k * TC)), abs(t - (TOUCH0 + (k + 1) * TC)))
    gaze = 0.1 + 0.9 * math.exp(-(near / 0.11) ** 2)
    sw = math.sin(2 * math.pi * (t / TC + OFF_R + 0.25))
    return dict(pel=np.array([px(t), 0.0, 0.89 + 0.015 * math.cos(4 * math.pi * (t / TC + OFF_R))]), yaw=0.0, lf=0.08, ls=0.0,
                la=la, lyaw=ly, lpit=lp, ra=ra, ryaw=ry, rpit=rp, ab=0.25, sw=0.8 * sw, gaze=gaze)


# ── 시저스: 공을 몰고 와 멈춤 → 오른발로 공 앞을 안→밖 넘기기 1.72초 + 상체 오른쪽 → 바깥에 디딤 → 왼발 바깥 첫 터치 2.45초 → 대각선 가속
DIR = np.array([0.55, 0.835])
SCISSORS = keyframes([
    dict(t=0.00, pel=(-1.05, 0.10, 0.92), la=(-0.98, 0.20, 0.08), ra=(-1.18, 0.00, 0.08), ab=0.2, sw=0.3, gaze=0.5),
    dict(t=0.40, pel=(-0.85, 0.10, 0.91), ra=(-0.75, 0.00, 0.08), sw=-0.3),
    dict(t=0.75, pel=(-0.64, 0.11, 0.91), la=(-0.55, 0.20, 0.08), sw=0.3),
    dict(t=1.05, pel=(-0.46, 0.11, 0.90), ra=(-0.42, 0.00, 0.08), sw=-0.2),
    dict(t=1.35, pel=(-0.25, 0.12, 0.88), lf=0.06, la=(-0.22, 0.20, 0.08), ra=(-0.45, 0.02, 0.15), rpit=-10, sw=0, ab=0.4),
    dict(t=1.55, pel=(-0.18, 0.08, 0.88), yaw=-5, ra=(-0.12, 0.10, 0.24), ryaw=20, rpit=-15),
    dict(t=1.72, pel=(-0.15, 0.03, 0.87), yaw=-12, ls=-0.05, ra=(0.17, 0.02, 0.27), ryaw=-10, ab=0.6),
    dict(t=1.88, pel=(-0.12, -0.04, 0.86), yaw=-20, ls=-0.10, ra=(0.12, -0.24, 0.20), ryaw=-50, rpit=-5),
    dict(t=2.02, pel=(-0.12, -0.12, 0.84), yaw=-25, ls=-0.13, lf=0.10, ra=(0.00, -0.36, 0.08), ryaw=-45, rpit=0, ab=0.8),
    dict(t=2.15, pel=(-0.13, -0.08, 0.85), yaw=-10, ls=-0.05, la=(-0.22, 0.20, 0.09), lpit=10),
    dict(t=2.32, pel=(-0.12, -0.03, 0.86), yaw=5, ls=0.03, la=(-0.20, -0.02, 0.14), lyaw=-25, lpit=0),
    dict(t=2.45, pel=(-0.10, 0.00, 0.86), yaw=15, ls=0.06, la=(-0.15, -0.10, 0.10), lyaw=-30, lpit=-10),
    dict(t=2.65, pel=(0.02, 0.12, 0.88), yaw=40, ls=0.02, la=(0.05, 0.12, 0.08), lyaw=40, lpit=0, ab=0.5),
    dict(t=2.78, ra=(0.15, 0.10, 0.20), ryaw=10, sw=0.4),
    dict(t=2.95, pel=(0.18, 0.28, 0.90), yaw=50, ls=0, lf=0.12, ra=(0.30, 0.36, 0.08), ryaw=50),
    dict(t=3.15, la=(0.15, 0.30, 0.12), sw=-0.4),
    dict(t=3.30, pel=(0.38, 0.58, 0.90), yaw=56, la=(0.44, 0.76, 0.08), lyaw=56),
    dict(t=3.50, ra=(0.48, 0.62, 0.15), sw=0.3),
    dict(t=3.65, pel=(0.55, 0.85, 0.90), ra=(0.66, 0.86, 0.08), ryaw=56, lf=0.06),
    dict(t=3.85, la=(0.48, 0.88, 0.11)),
    dict(t=4.05, pel=(0.57, 0.91, 0.91), la=(0.49, 0.97, 0.08), sw=0, ab=0.3, gaze=0.6),
    dict(t=4.45, pel=(0.575, 0.915, 0.92), lf=0.03, ab=0.15),
    dict(t=5.00),
])


def scissors_ball(t):
    if t < 1.25:
        u = t / 1.25
        return (-0.55 + 0.55 * (1 - (1 - u) ** 2), 0, BALL_R)
    if t < 2.45:
        return (0, 0, BALL_R)
    dt = min(t - 2.45, 2.0)
    s = 1.6 * dt - 0.4 * dt * dt
    return (DIR[0] * s, DIR[1] * s, BALL_R)


SKILLS = {
    'instep_kick': dict(params=INSTEP, ball=instep_ball,
                        cams=dict(side=Cam('side', 6, 3.0, (-0.25, 0)), front=Cam('front', 9, 2.9, (0, 0.25)))),
    'inside_trap': dict(params=TRAP, ball=trap_ball,
                        cams=dict(side=Cam('side', 6, 2.7, (0.1, 0)), front=Cam('front', 9, 2.7, (0, 0.1)))),
    'outside_dribble': dict(params=DRIBBLE, ball=dribble_ball, sight=True,
                            ground_marks=lambda t: [math.floor(px(t)) + k for k in range(-3, 5)],
                            cams=dict(side=Cam('side', 6, 2.8, (0.25, 0), follow=px), front=Cam(145, 6, 2.6, (0.3, 0.0), follow=px))),
    'scissors': dict(params=SCISSORS, ball=scissors_ball, cones=[(1.6, -0.55, 0)],
                     cams=dict(side=Cam('side', 6, 3.1, (0.1, 0)), front=Cam('front', 8, 3.4, (0, 0.45)))),
}

if __name__ == '__main__':
    names = sys.argv[1:] or list(SKILLS)
    for nm in names:
        s = SKILLS[nm]
        render(nm, s['params'], s['cams'], s['ball'], s.get('cones', ()), s.get('ground_marks'), s.get('sight', False))
        print('done', nm)
