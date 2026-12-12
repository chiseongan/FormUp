"""야구 5개 기술 시범 동작 (오른손잡이). python3 baseball.py [이름...]

좌표: x = 던지는/공이 가는 목표 방향, y = 왼쪽, z = 위. 단위 m.
"""
import math, sys
import numpy as np
from engine import smooth_elbows, keyframes, body, Cam, render

G = np.array([0, 0, -9.8])


def unit(v):
    v = np.asarray(v, float); return v / np.linalg.norm(v)


def glove_at(J):
    fa = unit(J['lwri'] - J['lelb']); return J['lwri'] + 0.07 * fa


def hand_ball(J):
    fa = unit(J['rwri'] - J['relb']); return J['rwri'] + 0.05 * fa


def flight(p0, v, dt, floor=0.037):
    p = np.asarray(p0, float) + np.asarray(v, float) * dt + 0.5 * G * dt * dt
    p[2] = max(p[2], floor); return p


# 두 손이 가슴 앞에 모인 세트 자세의 팔꿈치 방향
LEH, REH = (0.4, -0.3, -1), (-0.4, -0.3, -1)

# ── 기본 던지기: 옆으로 서기 → 앞발로 목표 가리키며 스텝 → 큰 L자(팔꿈치 어깨 높이) → 골반·어깨 회전, 1.95초 릴리스 → 반대 무릎 바깥까지 팔로스루
def _torso(J):
    l = unit(J['lsho'] - J['rsho']); up = unit(J['neck'] - (J['lhip'] + J['rhip']) / 2); f = unit(np.cross(l, up))
    return f, l, up


def with_cocking(keys, t_pre, t_mer):
    """코킹: 앞발 착지 뒤 팔을 뒤로 젖혀 최대 외회전(아래팔이 뒤로 눕는 자세)을 만든 다음 가속으로 넘어간다."""
    base = keyframes(keys); extra = []
    for t, back, upw in ((t_pre, 0.40, 0.92), (t_mer, 0.90, 0.44)):
        J = body(base(t)); f, l, up = _torso(J)
        E = J['rsho'] + 0.29 * unit(-0.85 * l + 0.25 * f + 0.05 * up)   # 팔꿈치: 어깨 높이, 몸 옆
        W = E + 0.27 * unit(-back * f + upw * up)                         # 손: 팔꿈치 뒤로 젖혀짐
        hint = E - (J['rsho'] + W) / 2
        extra.append(dict(t=t, sparse=True, rw=tuple(W), reh=tuple(hint)))
    return keyframes(sorted(list(keys) + extra, key=lambda k: k['t']))



def straight_front_leg(P, t0, blend=0.30, L=0.909):
    """t0(릴리스) 이후로는 앞다리(왼다리)가 쭉 펴지도록 골반 높이를 맞춘다."""
    def fix_back(p):
        # 뒷다리가 닿을 수 없을 만큼 멀면 발이 끌려오며 바닥에서 살짝 뜬다
        J = body(p); v = J['rank'] - J['rhip']; d = float(np.linalg.norm(v))
        if d > 0.905:
            p['ra'] = tuple(J['rhip'] + v / d * 0.905)
        return p

    def Q(t):
        p = P(t)
        if t <= t0:
            return fix_back(p)
        J = body(p); la = J['lank']; hip = J['lhip']
        dxy = float(np.linalg.norm((hip - la)[:2]))
        if dxy >= L:
            return p
        want = la[2] + math.sqrt(L * L - dxy * dxy)
        w = min((t - t0) / blend, 1.0); w = w * w * (3 - 2 * w)
        pel = np.array(p['pel'], float); pel[2] += w * (want - hip[2]); p['pel'] = pel
        return fix_back(p)
    return Q



THROW_KEYS = ([
    dict(t=0.00, pel=(-0.15, 0.0, 0.92), yaw=-90, la=(0.12, 0.0, 0.08), lyaw=-90, ra=(-0.40, 0.0, 0.08), ryaw=-90,
         lw=(-0.12, -0.25, 1.20), lwk=1, rw=(-0.17, -0.24, 1.20), rwk=1, leh=LEH, reh=REH, gaze=0),
    dict(t=0.50),
    dict(t=0.90, pel=(-0.25, 0.0, 0.90), lf=0.0, la=(0.02, 0.0, 0.16), lyaw=-70),
    dict(t=1.15, pel=(-0.10, 0.0, 0.88), la=(0.35, 0.02, 0.12), lyaw=-20,
         lw=(0.25, -0.18, 1.25), leh=(0, -1, -0.2), rw=(-0.55, -0.15, 0.95), reh=(0, -1, -0.3)),
    dict(t=1.45, pel=(0.08, 0.0, 0.86), yaw=-75, syaw=-15, lf=0.02, la=(0.55, 0.02, 0.08), lyaw=0,
         lw=(0.40, -0.10, 1.30), rw=(-0.40, 0.02, 1.64), reh=(-1, 0, -0.6)),
    dict(t=1.55),
    dict(t=1.75, pel=(0.20, 0.0, 0.86), yaw=-30, syaw=-25, lf=0.06, ra=(-0.40, 0.0, 0.10), ryaw=-60, rpit=20,
         lw=(0.28, -0.04, 1.15), leh=(0, -1, -1)),
    dict(t=1.95, pel=(0.30, 0.02, 0.85), yaw=-5, syaw=5, lf=0.14, lw=(0.26, 0.14, 1.05), leh=(0, 0, -1),
         rw=(0.90, -0.12, 1.72), reh=(0.0, -0.6, -1)),
    dict(t=2.05, sparse=True, rw=(1.10, -0.02, 1.16)),
    dict(t=2.20, sparse=True, rw=(0.80, 0.22, 0.86)),
    dict(t=2.35, pel=(0.24, 0.03, 0.84), yaw=10, syaw=30, lf=0.30, ra=(-0.05, -0.05, 0.30), ryaw=0, rpit=-20,
         lw=(0.30, 0.24, 0.98), rw=(0.62, 0.32, 0.78), reh=(0.4, -0.4, -0.6)),
    dict(t=2.75, pel=(0.24, -0.03, 0.88), yaw=0, syaw=0, lf=0.22, ra=(0.30, -0.30, 0.08), rpit=0, rw=(0.56, -0.20, 0.88), reh=(0, -1, -0.6)),
    dict(t=3.40, pel=(0.25, 0.0, 0.92), lf=0.15, lw=(0.40, 0.24, 0.93), rw=(0.40, -0.24, 0.93), reh=(0, -1, -1), leh=(0, 1, -1), gaze=0.2),
    dict(t=5.00),
])
REL_T = 1.95
THROW = straight_front_leg(with_cocking(THROW_KEYS, 1.68, 1.86), REL_T)
_REL = hand_ball(body(THROW(REL_T)))


def throw_props(t, J):
    pr = [('glove', glove_at(J))]
    if t < 1.10:
        pr.append(('bb', (glove_at(J) + hand_ball(J)) / 2))
    elif t < REL_T:
        pr.append(('bb', hand_ball(J)))
    else:
        pr.append(('bb', flight(_REL, (15, 0, 0.6), t - REL_T)))
    return pr


# ── 기본 투구 폼: 세트 → 다리 들어 축발 균형 1.0초 → 홈 쪽으로 착지 1.8초(팔꿈치 어깨 높이) → 2.15초 릴리스 → 몸이 따라 넘어와 수비 자세
PITCH_KEYS = ([
    dict(t=0.00, pel=(-0.03, 0.0, 0.92), yaw=-90, la=(0.15, 0.0, 0.08), lyaw=-90, ra=(-0.20, 0.0, 0.08), ryaw=-90,
         lw=(0.0, -0.24, 1.10), lwk=1, rw=(-0.04, -0.24, 1.10), rwk=1, leh=LEH, reh=REH, gaze=0),
    dict(t=0.40),
    dict(t=1.00, pel=(-0.15, 0.0, 0.93), la=(0.02, -0.10, 0.50), lpit=-30, lw=(-0.10, -0.24, 1.28), rw=(-0.14, -0.24, 1.28)),
    dict(t=1.20),
    dict(t=1.50, pel=(0.05, 0.0, 0.86), la=(0.45, 0.0, 0.22), lyaw=-40, lpit=-10,
         lw=(0.30, -0.15, 1.25), leh=(0, -1, -0.2), rw=(-0.52, -0.12, 1.03), reh=(0, -1, -0.3)),
    dict(t=1.80, pel=(0.25, 0.0, 0.80), yaw=-75, syaw=-15, la=(0.80, 0.02, 0.08), lyaw=0, lpit=0,
         lw=(0.65, -0.08, 1.22), rw=(-0.22, 0.02, 1.58), reh=(-1, 0, -0.6)),
    dict(t=2.00, pel=(0.38, 0.0, 0.80), yaw=-30, syaw=-25, lf=0.08, ra=(-0.20, 0.0, 0.10), ryaw=-60, rpit=20,
         lw=(0.50, -0.02, 1.08), leh=(0, -1, -1)),
    dict(t=2.15, pel=(0.48, 0.02, 0.79), yaw=-5, syaw=5, lf=0.16, lw=(0.46, 0.14, 0.98), leh=(0, 0, -1),
         rw=(1.14, -0.12, 1.62), reh=(0.0, -0.6, -1)),
    dict(t=2.25, sparse=True, rw=(1.33, 0.02, 1.03)),
    dict(t=2.40, sparse=True, rw=(1.02, 0.30, 0.74)),
    dict(t=2.55, pel=(0.42, 0.03, 0.78), yaw=10, syaw=30, lf=0.34, ra=(0.20, -0.05, 0.35), ryaw=0, rpit=-20,
         lw=(0.50, 0.24, 0.92), rw=(0.95, 0.40, 0.64), reh=(0.4, -0.4, -0.6)),
    dict(t=2.95, pel=(0.44, -0.03, 0.84), yaw=0, syaw=0, lf=0.26, ra=(0.52, -0.32, 0.08), rpit=0,
         lw=(0.70, 0.16, 0.92), leh=(0, 1, -1), rw=(0.70, -0.14, 0.92), reh=(0, -1, -1)),
    dict(t=3.50, pel=(0.45, -0.02, 0.86), lf=0.18, gaze=0.1),
    dict(t=5.00),
])
P_REL = 2.15
PITCH = straight_front_leg(with_cocking(PITCH_KEYS, 1.94, 2.06), P_REL)
_PREL = hand_ball(body(PITCH(P_REL)))


def pitch_props(t, J):
    pr = [('glove', glove_at(J))]
    if t < 1.40:
        pr.append(('bb', (glove_at(J) + hand_ball(J)) / 2))
    elif t < P_REL:
        pr.append(('bb', hand_ball(J)))
    else:
        pr.append(('bb', flight(_PREL, (18, 0, -0.8), t - P_REL)))
    return pr


# ── 땅볼 포구: 넓게 준비 → 두 걸음 앞으로 → 엉덩이 낮추고 글러브를 다리 앞 바닥에 → 2.0초 포구, 맨손으로 덮기 → 배꼽 앞으로 당겨 송구 준비
GROUNDER = keyframes([
    dict(t=0.00, pel=(-0.55, 0.0, 0.84), yaw=0, lf=0.10, la=(-0.55, 0.26, 0.08), ra=(-0.55, -0.26, 0.08),
         lw=(-0.30, 0.20, 0.86), lwk=1, rw=(-0.30, -0.20, 0.86), rwk=1, leh=(0, 1, -1), reh=(0, -1, -1), gaze=0.6),
    dict(t=0.50),
    dict(t=0.85, pel=(-0.38, 0.0, 0.83), ra=(-0.25, -0.28, 0.08), rw=(-0.12, -0.20, 0.84), lw=(-0.12, 0.20, 0.84)),
    dict(t=1.15, pel=(-0.18, 0.02, 0.78), la=(0.02, 0.30, 0.08), lw=(0.05, 0.20, 0.70), rw=(0.05, -0.18, 0.72)),
    dict(t=1.30, ra=(-0.12, -0.30, 0.08)),
    dict(t=1.60, pel=(-0.15, 0.0, 0.58), lf=0.28, lw=(0.30, 0.05, 0.12), leh=(0, 1, -0.2), rw=(0.26, -0.10, 0.30), reh=(0, -1, 0), gaze=1.0),
    dict(t=2.00),
    dict(t=2.12, rw=(0.31, 0.02, 0.20)),
    dict(t=2.60, pel=(-0.12, 0.0, 0.72), lf=0.15, lw=(0.02, 0.04, 0.95), leh=(0, 1, -1), rw=(0.00, -0.04, 0.98), reh=(0, -1, -1), gaze=0.3),
    dict(t=3.10, pel=(0.0, 0.0, 0.86), yaw=-80, lf=0.04, ra=(-0.15, -0.02, 0.08), ryaw=-90, la=(0.32, 0.03, 0.08), lyaw=-45,
         rw=(-0.40, 0.03, 1.55), reh=(-1, 0, -0.6), lw=(0.30, -0.10, 1.30), leh=(0, -1, -0.2), gaze=0.0),
    dict(t=5.00),
])
G_CATCH = 2.0


def grounder_props(t, J):
    g = glove_at(J); pr = [('glove', g)]
    if t < G_CATCH:
        u = (G_CATCH - t) / G_CATCH
        pr.append(('bb', np.array([0.36 + 5.6 * u ** 1.2, 0.05, 0.037])))
    elif t < 2.6:
        pr.append(('bb', g + np.array([0.02, 0, 0.0])))
    else:
        pr.append(('bb', hand_ball(J)))
    return pr


# ── 플라이 포구: 낙하지점으로 먼저 달려감 → 공보다 한 걸음 뒤에서 기다림 → 2.6초 이마 위 눈높이에서 두 손으로 → 앞으로 나오며 송구 준비
C_FLY, V_FLY, T_FLY = np.array([0.30, 0.0, 1.92]), np.array([-3.5, 0.0, -5.5]), 2.6
FLY = keyframes([
    dict(t=0.00, pel=(-1.40, 0.70, 0.90), yaw=-32, la=(-1.30, 0.86, 0.08), lyaw=-32, ra=(-1.50, 0.54, 0.08), ryaw=-32, ab=0.2, gaze=-0.5),
    dict(t=0.40, pel=(-1.18, 0.58, 0.88), ra=(-1.05, 0.48, 0.08), sw=0.6),
    dict(t=0.70, pel=(-0.85, 0.40, 0.88), la=(-0.72, 0.42, 0.08), sw=-0.6),
    dict(t=1.00, pel=(-0.55, 0.22, 0.88), ra=(-0.42, 0.12, 0.08), sw=0.6),
    dict(t=1.30, pel=(-0.28, 0.06, 0.88), yaw=-12, la=(-0.12, 0.17, 0.08), lyaw=-10, sw=-0.4),
    dict(t=1.60, pel=(-0.24, 0.0, 0.90), yaw=0, ra=(-0.32, -0.18, 0.08), ryaw=0, lyaw=0, sw=0, ab=0.15, gaze=-0.8),
    dict(t=2.00, la=(-0.04, 0.17, 0.08), lw=(0.02, 0.14, 1.45), lwk=1, rw=(0.0, -0.12, 1.40), rwk=1, leh=(0, 1, -0.6), reh=(0, -1, -0.6)),
    dict(t=2.30, pel=(-0.10, 0.01, 0.90), ra=(-0.12, -0.17, 0.10), rpit=10),
    dict(t=2.60, pel=(0.04, 0.02, 0.92), la=(0.20, 0.18, 0.08), lw=(0.25, 0.05, 1.82), rw=(0.23, -0.07, 1.80), leh=(0, 1, -0.5), reh=(0, -1, -0.5), gaze=-0.9),
    dict(t=3.00, pel=(0.22, 0.02, 0.88), yaw=-45, ra=(0.30, -0.12, 0.08), ryaw=-70, rpit=0,
         lw=(0.30, -0.10, 1.35), rw=(0.14, -0.18, 1.42), leh=(0, -1, -0.5), reh=(0, -1, -1), gaze=0.0),
    dict(t=3.40, pel=(0.48, 0.0, 0.86), yaw=-80, syaw=0, la=(0.85, 0.05, 0.08), lyaw=0,
         lw=(0.80, -0.10, 1.28), leh=(0, -1, -0.2), rw=(0.12, 0.03, 1.62), reh=(-1, 0, -0.6)),
    dict(t=5.00),
])


def fly_props(t, J):
    g = glove_at(J); pr = [('glove', g)]
    if t < T_FLY:
        dt = t - T_FLY; bp = C_FLY + V_FLY * dt + 0.5 * G * dt * dt
        if dt > -1.15:  # 그 전에는 공이 아직 화면 밖 멀리 있다
            pr.append(('shadow', np.array([bp[0], bp[1], 0.0])))
            pr.append(('bb', bp))
    elif t < 2.95:
        pr.append(('bb', g))
    else:
        pr.append(('bb', hand_ball(J)))
    return pr


# ── 타격 스윙: 준비 → 앞발 작게 딛고 체중은 뒤 → 골반 먼저, 어깨 나중 → 손이 먼저, 2.05초 몸 앞에서 임팩트 → 머리 고정하고 끝까지
BAT_KEYS = [
    # 준비: 발은 넓게, 무릎 깊게, 상체는 홈플레이트 쪽으로 숙임. 손은 뒷어깨 높이, 뒷팔꿈치 들림. 배트 헤드는 앞(투수 쪽)으로 기울임
    dict(t=0.00, pel=(-0.10, 0.0, 0.80), yaw=-90, lf=0.0, wl=(0.0, -0.14, 0), la=(0.28, 0.0, 0.08), lyaw=-80, ra=(-0.48, 0.0, 0.08), ryaw=-95,
         lw=(-0.33, -0.40, 1.30), lwk=1, rwk=1, bat=(0.42, 0.02, 0.91), leh=(0.3, -0.3, -1), reh=(-1, 0.3, -0.25), gaze=0.0, sperp=1),
    dict(t=0.80),
    dict(t=1.25, pel=(-0.16, 0.0, 0.80), la=(0.24, 0.0, 0.13), lyaw=-85, lw=(-0.38, -0.38, 1.32), bat=(0.32, 0.02, 0.95)),
    dict(t=1.60, pel=(-0.10, 0.0, 0.76), la=(0.58, 0.02, 0.08), lyaw=-65, lw=(-0.36, -0.38, 1.29), bat=(0.18, 0.02, 0.98)),
    # 스윙 직전: 앞을 향하던 헤드가 짧고 빠르게 뒤로 돌아 넘어간다
    dict(t=1.70, sparse=True, leh=(0.750, -0.433, -0.500)),
    dict(t=1.78, pel=(-0.08, 0.0, 0.75), yaw=-62, syaw=-22, ryaw=-70, rpit=15, wl=(-0.04, -0.18, 0),
         lw=(-0.30, -0.44, 1.14), reh=(-0.2, 0.0, -1), roll=-2, leh=(0.800, -0.462, -0.383)),
    dict(t=1.90, pel=(-0.06, 0.0, 0.77), yaw=-40, syaw=-25, ra=(-0.46, 0.0, 0.12), ryaw=-45, rpit=30, wl=(-0.08, -0.24, 0),
         reh=(0.1, -0.2, -1), roll=-5, leh=(0.859, -0.496, -0.131)),
    dict(t=1.84, sparse=True, leh=(0.837, -0.483, -0.259)),
    dict(t=1.93, sparse=True, leh=(0.859, -0.496, -0.131)),
    dict(t=1.96, sparse=True, leh=(0.916, -0.379, -0.131)),
    # 임팩트: 두 팔이 다 펴진 채 맞힌다
    dict(t=2.00, pel=(-0.03, 0.0, 0.775), yaw=-22, syaw=0, roll=-8, wl=(-0.10, -0.28, 0), bat=(0.15, -0.99, -0.04),
         ra=(-0.44, 0.0, 0.14), ryaw=-25, rpit=40, leh=(0.2, -0.3, -1), reh=(0.2, -0.3, -1)),
    dict(t=2.10, sparse=True, bat=(0.75, -0.62, -0.05)),
    dict(t=2.20, pel=(0.0, 0.0, 0.775), yaw=-2, syaw=5, roll=-4, wl=(-0.10, -0.18, 0), bat=(0.95, 0.25, 0.08)),
    dict(t=2.40, sparse=True, bat=(0.35, 0.90, 0.20)),
    # 팔로스루: 팔을 편 채 끝까지 돌아 앞어깨 쪽에서 마무리
    dict(t=2.60, pel=(0.04, 0.0, 0.785), yaw=15, syaw=35, roll=0, wl=(-0.08, -0.05, 0), bat=(-0.40, 0.85, 0.35),
         ra=(-0.40, 0.02, 0.14), ryaw=10, rpit=45, leh=(0.2, 0.3, -1), reh=(0, -0.3, -1)),
    dict(t=3.20, bat=(-0.55, 0.75, 0.35)),
    dict(t=5.00),
]

BAT_KEYS.sort(key=lambda k: k['t'])

def _wrists(G, d, ls, rs):
    lw = G - GRIP * unit(G - ls); Gt = G + 0.09 * d; rw = Gt - GRIP * unit(Gt - rs)
    return lw, rw


def _solve_hands(keys):
    """임팩트부터 끝까지 두 팔이 펴진(손목-어깨 0.565m) 손 위치를, 원하는 방향에 가장 가깝게 찾는다.
    1.84~2.0 사이는 왼팔이 점점 펴지도록 거리를 늘린다."""
    from scipy.optimize import minimize
    base = keyframes(keys); out = []
    want = {2.00: (0.45, -0.80, -0.95), 2.10: (0.90, -0.45, -0.35), 2.20: (0.95, 0.25, -0.05),
            2.30: (0.75, 0.65, 0.10), 2.40: (0.40, 0.92, 0.15), 2.50: (0.2, 0.98, 0.05), 2.60: (0.05, 1.0, 0.15), 3.20: (0.0, 1.0, 0.18)}
    sol = {}
    for t, wdir in want.items():
        p = base(t); J = body(p); ls, rs = J['lsho'], J['rsho']; mid = (ls + rs) / 2; d = unit(p['bat'])
        tgt = mid + 0.55 * unit(wdir)
        def cost(G):
            lw, rw = _wrists(G, d, ls, rs)
            return 2000 * (np.linalg.norm(lw - ls) - 0.576) ** 2 + 2000 * (np.linalg.norm(rw - rs) - 0.576) ** 2 + np.sum((G - tgt) ** 2)
        G = minimize(cost, tgt, method='Nelder-Mead', options=dict(xatol=1e-4, fatol=1e-7, maxiter=4000)).x
        sol[t] = G; out.append(dict(t=t, sparse=True, lw=tuple(G)))
    # 1.84 → 2.0: 왼팔이 점점 펴진다
    G0 = np.asarray(base(1.84)['lw'], float); G1 = sol[2.00]
    for t in (1.84, 1.90, 1.95):
        u = (t - 1.84) / 0.16
        p = base(t); J = body(p); ls = J['lsho']
        Gm = G0 + (G1 - G0) * (u * u * (3 - 2 * u))
        r0 = np.linalg.norm(G0 - body(base(1.84))['lsho']); r = r0 + (0.646 - r0) * u
        G = ls + r * unit(Gm - ls)
        out.append(dict(t=t, sparse=True, lw=tuple(G)))
    merged = [dict(k) for k in keys]
    for o in out:
        hit = next((k for k in merged if abs(k['t'] - o['t']) < 1e-9), None)
        if hit:
            hit['lw'] = o['lw']
        else:
            merged.append(o)
    return keyframes(sorted(merged, key=lambda k: k['t'])), sol


GRIP = 0.07
BAT_KF, _HANDS = _solve_hands(BAT_KEYS)


def _tframe(J):
    l = unit(J['lsho'] - J['rsho']); up = J['neck'] - (J['lhip'] + J['rhip']) / 2
    up = unit(up - np.dot(up, l) * l); f = unit(np.cross(l, up))   # 직교 기준
    return f, l, up


T_COCK, T_REL0, T_LEVEL, T_REL1 = 1.60, 1.88, 1.95, 2.00   # 손목 아끼기 → 1.88초부터 손목으로 배트를 평행하게 내림 → 평평하게 임팩트
LAG_YAW = math.radians(-140)   # 배트가 평평해졌을 때 헤드 방향(포수·홈플레이트 쪽)
_Jc = body(BAT_KF(T_COCK)); _fc = _tframe(_Jc)
_BLOC = np.array([float(np.dot(unit(BAT_KF(T_COCK)['bat']), ax)) for ax in _fc])


def _slerp(a, b, u):
    a, b = unit(a), unit(b); om = math.acos(min(max(float(np.dot(a, b)), -1), 1))
    if om < 1e-4:
        return b
    return unit((math.sin((1 - u) * om) * a + math.sin(u * om) * b) / math.sin(om))


def _sm(u):
    u = min(max(u, 0.0), 1.0); return u * u * (3 - 2 * u)


def BAT(t):
    """키프레임 lw 는 아래 손이 배트를 잡은 위치. 손목은 그보다 7cm 몸 쪽(어깨 쪽)에 둔다.
    1.60~1.88초: 배트는 몸통에 붙어서 몸이 도는 만큼만 돈다(손목 아낌).
    1.88~1.95초: 손목으로 배트를 땅과 평행하게 내린다.  1.95~2.00초: 평평한 채로 공 쪽으로 돌아 나와 임팩트."""
    p = BAT_KF(t)
    if T_COCK < t < T_REL1:
        f, l, up = _tframe(body(p))
        held = unit(_BLOC[0] * f + _BLOC[1] * l + _BLOC[2] * up)
        level = np.array([math.cos(LAG_YAW), math.sin(LAG_YAW), 0.0])
        if t <= T_REL0:
            d = held
        elif t <= T_LEVEL:
            d = _slerp(held, level, _sm((t - T_REL0) / (T_LEVEL - T_REL0)))
        else:
            imp = unit(BAT_KF(T_REL1)['bat']); yi = math.atan2(imp[1], imp[0])
            u = _sm((t - T_LEVEL) / (T_REL1 - T_LEVEL)); y = LAG_YAW + (yi - LAG_YAW) * u
            d = unit(np.array([math.cos(y), math.sin(y), imp[2] * u]))
        p['bat'] = d
    d = unit(p['bat']); G = np.asarray(p['lw'], float)
    J0 = body(p)
    p['lw'] = G - GRIP * unit(G - J0['lsho'])
    Gt = G + 0.09 * d
    p['rw'] = Gt - GRIP * unit(Gt - J0['rsho'])
    p['grip'] = G; p['batd'] = d
    return p


B_HIT = 2.00
CONTACT = _HANDS[2.00] + 0.7 * unit(BAT_KF(2.00)['bat'])


def bat_props(t, J):
    p = BAT(t); d = p['batd']; G = p['grip']
    pr = [('bat', G - 0.06 * d, G + 0.84 * d)]
    if t < B_HIT:
        dt = B_HIT - t; pr.append(('bb', CONTACT + np.array([14 * dt, 0, 0.5 * dt])))
    else:
        pr.append(('bb', flight(CONTACT, (22, -4, 7), t - B_HIT)))
    return pr


SKILLS = {
    'batting': dict(params=BAT, props=bat_props,
                    cams=dict(side=Cam('side', 6, 3.0, (0.0, 0)), front=Cam('front', 9, 3.0, (0, -0.45)))),
    'pitching': dict(params=PITCH, props=pitch_props,
                     cams=dict(side=Cam('side', 6, 3.4, (0.3, 0)), front=Cam('front', 10, 3.0, (0, 0.0)))),
    'grounder': dict(params=GROUNDER, props=grounder_props,
                     cams=dict(side=Cam('side', 6, 3.0, (0.2, 0)), front=Cam('front', 9, 2.8, (0, 0.0)))),
    'fly_ball': dict(params=FLY, props=fly_props,
                     cams=dict(side=Cam('side', 6, 3.4, (-0.3, 0), zc=1.2, ycen=0.5), front=Cam('front', 9, 3.2, (0, 0.25), zc=1.2, ycen=0.5))),
    'overhand_throw': dict(params=THROW, props=throw_props,
                           cams=dict(side=Cam('side', 6, 3.2, (0.15, 0)), front=Cam('front', 9, 3.0, (0, 0.0)))),
}
for _s in SKILLS.values():   # 팔꿈치가 몇 프레임 만에 휙 도는 곳만 부드럽게
    _s['params'] = smooth_elbows(_s['params'])

if __name__ == '__main__':
    for nm in sys.argv[1:] or list(SKILLS):
        s = SKILLS[nm]
        render(nm, s['params'], s['cams'], s.get('ball', lambda t: None), s.get('cones', ()), None, False,
               props=s.get('props'))
        print('done', nm)
