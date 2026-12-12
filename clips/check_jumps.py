# 프레임 튐 검사: python3 check_jumps.py <모듈> <기술>  (예: python3 check_jumps.py baseball batting)
# 관절 위치의 2차 차분(m/프레임²) 상위 6개를 보여 준다. 농구 기준으로 0.1 아래면 매끄럽다.
import sys, importlib, numpy as np
from engine import body
mod, nm = sys.argv[1], sys.argv[2]
P = importlib.import_module(mod).SKILLS[nm]['params']
keys = ['relb','rwri','lelb','lwri','rkne','lkne','rank','lank','neck','head','rsho','lsho']
X = np.array([[body(P(i/60))[k] for k in keys] for i in range(300)])  # 300 x K x 3
a = np.linalg.norm(X[2:]-2*X[1:-1]+X[:-2], axis=2)   # 298 x K
out=[]
for i in range(a.shape[0]):
    k=a[i].argmax(); out.append((a[i,k], (i+1)/60, keys[k]))
out.sort(reverse=True)
print(nm, 'max accel m/frame^2:', [(round(v,3),round(t,3),k) for v,t,k in out[:6]])
