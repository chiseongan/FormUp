// 종목·기술·요금제 정의. 사업계획서 3~5장 기준.

export const SPORTS = [
  { id: 'soccer', name: '축구', icon: '⚽' },
  { id: 'baseball', name: '야구', icon: '⚾' },
  { id: 'basketball', name: '농구', icon: '🏀' },
];

// [id, 이름, AI 분석 지원 예정 여부, 체크포인트 이름들]
const RAW = {
  soccer: [
    ['inside_pass', '인사이드 패스', true, ['디딤발 위치', '발목 고정', '임팩트 후 팔로스루']],
    ['instep_kick', '인스텝 킥', true, ['디딤발 위치', '상체 기울기', '발등 임팩트']],
    ['inside_trap', '인사이드 트래핑', true, ['몸의 방향', '발을 빼는 타이밍']],
    ['outside_dribble', '아웃사이드 드리블', false, ['터치 간격', '시선 처리']],
    ['scissors', '시저스 페인트', false, ['상체 속임 동작', '빠져나가는 첫 터치']],
  ],
  baseball: [
    ['batting', '타격 스윙', true, ['준비 자세', '골반 → 어깨 회전 순서', '머리 고정']],
    ['overhand_throw', '기본 던지기', true, ['앞발 방향', '팔꿈치 높이', '체중 이동']],
    ['pitching', '기본 투구 폼', true, ['축발 균형', '팔꿈치 높이', '착지 방향']],
    ['grounder', '땅볼 포구', false, ['낮은 자세', '글러브 위치']],
    ['fly_ball', '플라이 포구', false, ['낙하지점 이동', '눈높이 포구']],
  ],
  basketball: [
    ['jump_shot', '원핸드 점프슛', true, ['릴리스 순간 팔꿈치 각도', '무릎 펴기 → 점프 → 릴리스 순서']],
    ['layup', '레이업', true, ['두 걸음 리듬', '손끝 마무리']],
    ['chest_pass', '체스트 패스', false, ['손 모양', '팔 뻗기']],
    ['one_hand_dribble', '한 손 드리블', false, ['낮은 자세', '공 위치']],
    ['two_hand_dribble', '양손 드리블', false, ['낮게 넘기기', '받는 손 위치']],
  ],
};

// 계획서에 수치가 있는 항목만 범위를 넣는다. 나머지는 수석 코치 승인 대기.
const RANGES = {
  'basketball.jump_shot.0': { youth: [80, 100], adult: [85, 95] },
};

// 기술별 강의 제목. 2~4편은 체크포인트 순서와 맞춘다. 기본 던지기 외에는 코치 검토 전 초안이다.
const LESSON_TITLES = {
  'soccer.inside_pass': [
    '발 안쪽 어디에 맞추나', '디딤발은 공 옆 어디에 놓나', '발목이 풀리면 생기는 일', '패스가 뜨는 이유', '벽에 대고 혼자 주고받기', '움직이는 동료에게 주기',
  ],
  'soccer.instep_kick': [
    '발등으로 맞히는 감각', '디딤발과 공 사이 거리', '상체를 숙이면 공이 낮게 간다', '발등 한가운데로 때리기', '세워 둔 공 차기 연습', '굴러오는 공 바로 차기',
  ],
  'soccer.inside_trap': [
    '공을 멈추기 전에 보는 것', '공이 오는 쪽으로 몸 돌리기', '닿는 순간 발 빼기', '공이 멀리 튀는 이유', '벽에 차고 받아 보기', '받으면서 다음 방향 정하기',
  ],
  'soccer.outside_dribble': [
    '발 바깥쪽으로 밀어 보기', '공을 몸 가까이 두는 간격', '공만 보지 않고 달리기', '공이 발에서 멀어지는 이유', '콘 사이 지그재그', '수비를 옆에 두고 몰기',
  ],
  'soccer.scissors': [
    '발이 공을 넘어가는 순서', '어깨까지 같이 속이기', '속인 뒤 첫 터치는 크게', '수비가 속지 않는 이유', '멈춘 공으로 박자 익히기', '어느 거리에서 써야 하나',
  ],
  'baseball.batting': [
    '방망이 잡기와 서는 폭', '치기 전 자세 만들기', '골반이 먼저, 어깨는 나중', '공에서 눈이 떨어지는 이유', '받침대에 놓고 치기', '천천히 던진 공 맞히기',
  ],
  'baseball.overhand_throw': [
    '공 잡는 법과 옆으로 서기', '스텝: 발로 목표 가리키기', '팔: 큰 L자 만들기', '몸: 회전과 팔로스루', '혼자 하는 드릴 4가지', '실전 연결: 캐치볼과 잡고 던지기',
  ],
  'baseball.pitching': [
    '투수판에서 서는 법', '한 발로 중심 잡기', '팔꿈치를 어깨 높이로', '앞발이 향하는 곳', '수건으로 하는 섀도 피칭', '쉬어야 할 때와 투구 수',
  ],
  'baseball.grounder': [
    '글러브를 끼고 준비하기', '엉덩이를 낮추는 법', '글러브는 다리 앞 바닥에', '공이 가랑이로 빠지는 이유', '굴려 주는 공 받기', '잡고 바로 던지는 발동작',
  ],
  'baseball.fly_ball': [
    '뜬공을 무서워하지 않기', '공 아래로 먼저 달려가기', '눈높이에서 받기', '공이 머리 뒤로 넘어가는 이유', '말랑한 공 높이 던져 받기', '잡기 전에 동료와 소리 맞추기',
  ],
  'basketball.jump_shot': [
    '공 올려놓는 손 모양', '팔꿈치를 림 쪽으로', '무릎에서 손끝까지 한 번에', '슛이 짧거나 옆으로 가는 이유', '누워서 손목 스냅 연습', '드리블에서 멈춰 쏘기',
  ],
  'basketball.layup': [
    '어느 발로 뛰어오르나', '하나 둘, 두 걸음 박자', '백보드에 살짝 올려놓기', '공이 세게 튕겨 나오는 이유', '공 없이 걸음 맞추기', '드리블하다 이어 가기',
  ],
  'basketball.chest_pass': [
    '엄지가 뒤에 오게 잡기', '두 손으로 감싸 쥐는 모양', '팔을 끝까지 밀어 주기', '패스가 느리게 뜨는 이유', '벽의 표적 맞히기', '움직이는 동료 앞으로 주기',
  ],
  'basketball.one_hand_dribble': [
    '손바닥 말고 손가락으로 튀기기', '무릎 굽혀 낮게 튀기기', '공은 몸 옆, 허리 아래에', '공이 높이 튀는 이유', '제자리에서 한 손으로 튀기기', '걸으면서 앞을 보고 튀기기',
  ],
  'basketball.two_hand_dribble': [
    '한 손에 두 번, 그다음 넘기기', '무릎 아래로 낮게 넘기기', '받는 손은 공 위에서 기다리기', '넘기다 뺏기는 이유', '제자리에서 좌우 번갈아', '걸으면서 좌우 이어 가기',
  ],
};

// 강의 사진 카드. 사진 파일은 public/lessons/ 에 넣고 여기에 적으면 강의 상세에 카드 넘기기로 나온다.
// 예: 'soccer.inside_pass.1': [{ file: 'inside-pass-1-1.webp', caption: '발 안쪽, 복숭아뼈 아래 넓은 면으로 맞춰요' }]
// 비어 있는 강의는 "사진 카드 준비 중"으로 보인다.
const CARDS = {};

// 시범 클립(측면·정면 영상). 파일은 public/lessons/ 에 둔다. 클립이 있는 강의는 사진 카드 대신 이 플레이어가 나온다.
const NOTE = '영상은 시험용 선 그림이고, 코치 검토 전 초안이에요. 바를 누른 채 천천히 끌면 슬로우모션으로 볼 수 있어요.';
const CLIPS = {
  'soccer.inside_pass.1': {
    duration: 5, frontName: '정면', frontSub: '받는 쪽에서',
    side: { file: 'inside-pass-1-side.mp4', poster: 'inside-pass-1-side.jpg' },
    front: { file: 'inside-pass-1-front.mp4', poster: 'inside-pass-1-front.jpg' },
    note: NOTE,
    marks: [{ t: 1.2, label: '디딤발' }, { t: 1.9, label: '발목' }, { t: 2.4, label: '임팩트' }, { t: 3.2, label: '팔로스루' }],
    points: [
      { t: 1.2, view: 'front', title: '디딤발은 공 바로 옆에', body: '왼발을 공 옆에, 공 가운데와 나란한 위치에 디뎌요. 발끝은 공을 보낼 곳을 똑바로 가리켜요.', miss: '디딤발이 공보다 뒤에 있으면 공이 뜨고, 앞에 있으면 차는 발이 공에 닿기 전에 걸려요.' },
      { t: 1.2, view: 'front', title: '공과의 간격은 주먹 하나', body: '디딤발 안쪽과 공 사이를 주먹 하나(약 10cm) 띄워요. 차는 발이 지나갈 길을 만들어 주는 간격이에요.', miss: '너무 붙으면 발을 휘두를 공간이 없고, 너무 멀면 몸이 기울어 공이 옆으로 휘어요.' },
      { t: 1.9, view: 'side', title: '차는 발은 발목을 당겨 고정', body: '오른발을 바깥으로 90도 돌려 발 안쪽이 공을 향하게 하고, 발끝을 정강이 쪽으로 당겨 발목을 단단히 잠가요.', miss: '발목이 풀리면 맞는 순간 발이 흔들려서 공이 힘없이 굴러가거나 방향이 틀어져요.' },
      { t: 2.4, view: 'side', title: '복숭아뼈 아래 넓은 면으로 임팩트', body: '복숭아뼈 바로 아래와 앞쪽, 발 안쪽에서 가장 넓고 평평한 면으로 공의 가운데를 밀듯이 맞혀요.', miss: '발끝 쪽에 맞으면 방향이 틀어지고, 발등에 맞으면 공이 떠요.' },
      { t: 3.2, view: 'front', title: '처음부터 끝까지 일직선으로', body: '공을 맞힌 뒤에도 발을 멈추지 말고 목표를 향해 그대로 밀고 나가요. 엉덩이와 가슴도 목표를 봐요.', miss: '맞힌 뒤 발을 옆으로 휘두르면 공도 그 방향으로 빗나가요.' },
    ],
  },
  'soccer.instep_kick.1': {
    duration: 5, frontName: '정면', frontSub: '목표 쪽에서',
    side: { file: 'instep_kick-side.mp4', poster: 'instep_kick-side.jpg' },
    front: { file: 'instep_kick-front.mp4', poster: 'instep_kick-front.jpg' },
    note: NOTE,
    marks: [{ t: 1.25, label: '디딤발' }, { t: 1.8, label: '접기' }, { t: 2.3, label: '임팩트' }, { t: 2.95, label: '무릎' }],
    points: [
      { t: 1.35, view: 'front', title: '디딤발은 공 옆 한 뼘, 발끝은 목표로', body: '마지막 걸음을 크게 디뎌 왼발을 공 옆 한 뼘(15~20cm)쯤에 둬요. 발끝이 공을 보낼 곳을 가리켜야 공이 곧게 가요.', miss: '디딤발이 공보다 뒤에 있으면 공이 높이 뜨고, 너무 멀면 발끝에 맞아 옆으로 휘어요.' },
      { t: 1.8, view: 'side', title: '차는 다리를 뒤로 크게 접기', body: '오른 무릎을 굽혀 뒤꿈치가 엉덩이 쪽으로 올라오게 접어요. 이때부터 발등을 쭉 펴 발끝이 뒤를 향하게 해요. 허벅지가 먼저 나가고 무릎 아래가 채찍처럼 따라 나가요.', miss: '다리를 편 채 휘두르면 힘은 드는데 공에는 실리지 않아요.' },
      { t: 2.3, view: 'front', title: '하체까지 몸 전체를 30° 바깥으로', body: '디딤발을 딛는 순간부터 디딤발 쪽(공 반대쪽)으로 몸 전체를 기울여, 임팩트 때 디딤 다리부터 머리까지 약 30°가 되게 해요. 차는 쪽 골반이 올라가 발등을 편 채로도 발끝이 땅에 걸리지 않아요.', miss: '상체만 꺾고 하체가 서 있으면 차는 발이 지나갈 공간이 없어 발끝이 땅을 긁거나 발가락으로 차게 돼요.' },
      { t: 2.3, view: 'side', title: '발등은 끝까지 쭉 편 채로', body: '발등을 정강이와 일직선이 되게 쭉 펴서 발목을 잠그고, 신발 끈이 있는 발등 한가운데로 공의 가운데를 때려요. 접을 때부터 차고 나갈 때까지 계속 펴 둬요.', miss: '맞는 순간 발목이 풀리거나 발끝이 들리면 힘이 새고 방향도 틀어져요.' },
      { t: 2.85, view: 'side', title: '임팩트 후 무릎을 쭉 펴고 착지', body: '공을 맞힌 뒤 무릎을 끝까지 쭉 펴서 다리 전체로 목표를 향해 밀고 나가요. 그다음 차는 발로 먼저 내려와 몸 전체가 공을 따라가요.', miss: '맞히고 무릎을 굽힌 채 다리를 멈추면 힘이 끊겨 공이 약하고 방향도 흔들려요.' },
    ],
  },
  'soccer.inside_trap.1': {
    duration: 5, frontName: '정면', frontSub: '공이 오는 쪽에서',
    side: { file: 'inside_trap-side.mp4', poster: 'inside_trap-side.jpg' },
    front: { file: 'inside_trap-front.mp4', poster: 'inside_trap-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.8, label: '몸 방향' }, { t: 1.8, label: 'T자' }, { t: 2.4, label: '터치' }, { t: 3.4, label: '멈춤' }],
    points: [
      { t: 0.8, view: 'front', title: '공이 오는 쪽으로 몸을 돌리기', body: '공이 출발하면 바로 가슴과 골반을 공 쪽으로 돌려 정면으로 서요. 공이 오는 길 위에 몸이 있어야 해요.', miss: '몸이 옆으로 선 채 발만 뻗으면 공이 발에 맞고 옆으로 튀어요.' },
      { t: 1.4, view: 'side', title: '디딤발 무릎을 살짝 굽혀 낮게', body: '디딤발 무릎을 살짝 굽혀 중심을 낮추면 한 발로 서도 흔들리지 않아요.', miss: '다리를 꼿꼿이 펴고 서면 받는 순간 몸이 뒤로 밀려요.' },
      { t: 2.3, view: 'side', title: '받는 발은 T자로 들어 마중', body: '받는 발을 90도 돌려 발 안쪽이 공을 향하게 하고, 발목을 고정한 채 공 높이에 맞춰 살짝 앞으로 내밀어요.', miss: '발을 바닥에 붙인 채 기다리면 공이 발 밑으로 빠져요.' },
      { t: 2.4, view: 'side', title: '닿는 순간 발을 뒤로 빼기', body: '공이 발에 닿는 순간 발을 몸 쪽으로 부드럽게 당겨 공의 힘을 흡수해요. 날달걀을 받는다는 느낌이에요.', miss: '발에 힘을 주고 버티면 벽처럼 튕겨서 공이 멀리 가요.' },
      { t: 3.4, view: 'front', title: '공은 발 앞 가까이에 멈추기', body: '공이 발 앞 가까이에 멈추면 성공이에요. 다음 터치를 바로 할 수 있는 거리예요.', miss: '공이 한 걸음 이상 튀어 나가면 발을 빼는 타이밍이 늦었던 거예요.' },
    ],
  },
  'soccer.outside_dribble.1': {
    duration: 5, frontName: '대각선', frontSub: '앞 오른쪽에서',
    side: { file: 'outside_dribble-side.mp4', poster: 'outside_dribble-side.jpg' },
    front: { file: 'outside_dribble-front.mp4', poster: 'outside_dribble-front.jpg' },
    note: NOTE,
    marks: [{ t: 1.06, label: '터치' }, { t: 2.14, label: '시선' }, { t: 2.85, label: '자세' }],
    points: [
      { t: 1.06, view: 'front', title: '새끼발가락 쪽으로 밀기', body: '발끝을 안쪽으로 살짝 돌리고 내려서, 새끼발가락 쪽 발 바깥 면으로 공 뒤를 가볍게 밀어요.', miss: '발 옆면 전체로 치면 공이 옆으로 빠져요.' },
      { t: 1.42, view: 'side', title: '공은 한 걸음 앞에', body: '터치한 공이 몸에서 한 걸음(약 50cm) 앞을 굴러가게 힘을 조절해요. 언제든 다시 닿을 수 있는 거리예요.', miss: '세게 밀면 공이 발에서 멀어져 수비에게 뺏기기 쉬워요.' },
      { t: 1.78, view: 'side', title: '두 걸음에 한 번 터치', body: '오른발로 한 번 밀고, 왼발 한 걸음 뒤 다시 오른발로 밀어요. 걷는 박자에 터치를 맞추면 공이 일정하게 따라와요.', miss: '박자 없이 아무 때나 치면 공과 발이 엇갈려요.' },
      { t: 2.14, view: 'side', title: '터치 사이엔 앞을 보기', body: '공은 터치하는 순간에만 짧게 보고, 그 사이에는 고개를 들어 앞과 주변을 봐요. 점선이 시선 방향이에요.', miss: '공만 내려다보며 달리면 동료도 수비도 안 보여요.' },
      { t: 2.85, view: 'side', title: '무릎을 굽히고 상체는 앞으로', body: '무릎을 살짝 굽히고 상체를 조금 앞으로 기울이면, 공이 멀어졌을 때 바로 따라갈 수 있어요.', miss: '몸을 세우고 뛰면 방향을 바꾸거나 멈추기 어려워요.' },
    ],
  },
  'soccer.scissors.1': {
    duration: 5, frontName: '정면', frontSub: '수비 쪽에서',
    side: { file: 'scissors-side.mp4', poster: 'scissors-side.jpg' },
    front: { file: 'scissors-front.mp4', poster: 'scissors-front.jpg' },
    note: NOTE,
    marks: [{ t: 1.72, label: '넘기기' }, { t: 2.45, label: '첫 터치' }, { t: 3.3, label: '가속' }],
    points: [
      { t: 1.72, view: 'front', title: '공 앞을 안에서 바깥으로 넘기기', body: '오른발을 공 왼쪽 뒤에서 들어 공 앞쪽을 반원 그리듯 지나 바깥쪽으로 넘겨요. 발은 공에 닿지 않아요.', miss: '공 뒤쪽으로 넘기면 동작이 작아 수비가 속지 않아요.' },
      { t: 1.95, view: 'front', title: '어깨와 상체까지 같이 속이기', body: '발을 넘길 때 오른쪽 어깨를 떨어뜨리고 상체를 같은 쪽으로 기울여요. 수비는 발보다 몸통을 보고 반응해요.', miss: '발만 움직이고 몸이 서 있으면 수비가 따라오지 않아요.' },
      { t: 2.05, view: 'front', title: '넘긴 발로 디디고 밀어내기', body: '넘긴 오른발을 공 바깥쪽에 디디고, 그 발로 바닥을 밀어 몸을 반대쪽으로 튕겨요.', miss: '넘긴 발에 체중이 다 실리면 반대로 빠져나갈 수 없어요.' },
      { t: 2.45, view: 'front', title: '반대 방향 첫 터치는 크게', body: '왼발 바깥쪽으로 공을 대각선 앞으로 크게 밀어요. 수비가 속은 틈만큼 공을 멀리 보내야 빠져나가요.', miss: '터치가 작으면 수비가 다시 발을 뻗어 공을 건드려요.' },
      { t: 3.0, view: 'side', title: '터치 후 바로 가속', body: '공을 민 방향으로 바로 두세 걸음 빠르게 뛰어 공을 다시 잡아요.', miss: '속인 뒤 멈칫하면 수비가 다시 따라붙어요.' },
    ],
  },
  'baseball.batting.1': {
    duration: 5, sideName: '정면', sideSub: '몸 앞에서', frontName: '투수 쪽', frontSub: '투수 쪽에서',
    side: { file: 'bb_batting-side.mp4', poster: 'bb_batting-side.jpg' },
    front: { file: 'bb_batting-front.mp4', poster: 'bb_batting-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.5, label: '준비' }, { t: 1.6, label: '딛기' }, { t: 2.0, label: '임팩트' }, { t: 2.6, label: '마무리' }],
    points: [
      { t: 0.5, view: 'side', title: '넓게 서고 무릎은 깊게, 배트 헤드는 앞으로', body: '발을 어깨보다 훨씬 넓게 벌리고 무릎을 깊게 굽혀 낮게 앉아요. 상체는 홈플레이트 쪽으로 살짝 숙이고, 두 손은 뒷어깨 높이, 뒷팔꿈치는 들어 올려요. 배트 헤드는 투수 쪽(앞)으로 기울여 들어요.', miss: '다리를 펴고 높게 서면 낮은 공에 대응하지 못하고 하체 힘을 쓰기 어려워요.' },
      { t: 1.6, view: 'side', title: '앞발을 넓게 딛고 손은 뒤에', body: '체중을 뒷다리에 모았다가 앞발을 넓게 내딛어요. 손과 상체는 뒤에 남기고, 배트는 준비 자세의 각도 그대로 몸에 붙여 둬요.', miss: '앞발을 딛으며 배트를 따로 뒤로 돌리거나 흔들면 스윙이 커지고 늦어져요.' },
      { t: 1.9, view: 'front', title: '배트가 아니라 몸이 돈다, 손목은 아끼기', body: '뒷무릎을 앞쪽 아래로 밀어 넣으며 골반이 먼저, 이어서 상체가 돌아요. 배트는 스스로 돌지 않고 세운 각도 그대로 몸통에 붙어서, 몸이 도는 만큼 같이 돌며 손과 함께 쭉 앞으로 나와요. 손목은 아껴 두고, 왼팔은 조금씩 펴져요. 상체가 홈플레이트 쪽으로 기울수록 오른 어깨는 내려오고 그만큼 왼 어깨는 올라가요. 어깨선은 척추와 늘 직각이에요. 왼 팔꿈치는 몸 앞쪽으로 들려 왼 겨드랑이가 몸통에 닿지 않아요.', miss: '손목으로 배트를 먼저 돌리면 헤드가 일찍 나와 힘이 빠지고 공에 늦거나 빗맞아요.' },
      { t: 1.92, view: 'side', title: '손목으로 배트를 평행하게 내려 맞히기', body: '몸이 거의 다 돌았을 때 아껴 둔 손목을 써서, 세워져 있던 배트를 땅과 평행하게 내려요. 평평해진 배트가 그대로 공이 오는 높이를 따라 돌아 나와 맞고, 맞는 순간 두 팔은 모두 쭉 펴져요. 상체는 홈플레이트 쪽으로 기울고 앞다리는 펴서 버텨요.', miss: '배트를 위에서 아래로 찍어 내리거나 일찍 눕히면 공과 만나는 구간이 짧아져 빗맞기 쉬워요.' },
      { t: 2.3, view: 'side', title: '팔을 편 채로 끝까지 팔로스루', body: '맞힌 뒤에도 두 팔을 편 채로 투수 쪽, 그다음 앞어깨 쪽으로 크게 돌려 끝까지 마무리해요. 두 손은 끝까지 배트를 잡아요.', miss: '맞히자마자 팔을 접으면 스윙 반경이 작아져 타구가 멀리 가지 않아요.' },
    ],
  },
  'baseball.overhand_throw.1': {
    duration: 5, sideSub: '던지는 팔 쪽', frontName: '정면', frontSub: '받는 쪽에서',
    side: { file: 'bb_overhand_throw-side.mp4', poster: 'bb_overhand_throw-side.jpg' },
    front: { file: 'bb_overhand_throw-front.mp4', poster: 'bb_overhand_throw-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.3, label: '옆으로' }, { t: 1.4, label: 'L자' }, { t: 2.0, label: '릴리스' }, { t: 2.75, label: '마무리' }],
    points: [
      { t: 0.3, view: 'front', title: '옆으로 서서 앞 어깨는 목표로', body: '글러브 쪽 어깨가 던질 곳을 향하게 옆으로 서요. 공은 글러브 안에서 손가락 두 개로 실밥을 잡아요.', miss: '목표를 정면으로 보고 서면 팔로만 던지게 돼요.' },
      { t: 1.45, view: 'front', title: '앞발 발끝으로 목표 가리키기', body: '앞발을 목표 쪽으로 한 걸음 딛으며 발끝이 목표를 똑바로 가리키게 해요. 공이 가는 길이 발에서 정해져요.', miss: '앞발이 옆으로 열리거나 닫히면 공도 그쪽으로 빗나가요.' },
      { t: 1.86, view: 'side', title: '큰 L자에서 팔을 뒤로 젖히기', body: '앞발이 닿을 때 던지는 팔은 팔꿈치가 어깨 높이, 아래팔은 하늘을 향한 큰 L자예요. 몸이 돌기 시작하면 팔꿈치 높이는 그대로 두고 아래팔이 뒤로 눕듯이 젖혀졌다가(코킹), 그 반동으로 앞으로 나가요.', miss: '팔꿈치가 어깨보다 낮으면 어깨와 팔꿈치에 무리가 가고 공이 떠요.' },
      { t: 1.95, view: 'side', title: '골반 다음 어깨, 체중은 앞발로', body: '골반이 먼저 목표 쪽으로 돌고 어깨가 따라와요. 뒷발에 있던 체중이 앞발로 넘어가며 공을 머리 앞에서 놓아요.', miss: '체중이 뒤에 남은 채 던지면 공이 약하고 높게 떠요.' },
      { t: 2.35, view: 'side', title: '던진 손은 반대 무릎 바깥까지', body: '공을 놓은 뒤에도 팔을 멈추지 말고 글러브 쪽 무릎 바깥까지 내려와요. 앞으로 튕겨 나가려는 힘은 앞다리(왼다리)로 받아 내며 무릎을 서서히 쭉 펴서 버텨요. 골반은 앞발 뒤에 남고 상체가 앞으로 숙여지며, 피니시까지 앞다리는 편 채로 둬요.', miss: '공을 놓자마자 팔을 멈추면 어깨가 브레이크를 걸어 다치기 쉬워요.' },
    ],
  },
  'baseball.pitching.1': {
    duration: 5, sideSub: '던지는 팔 쪽', frontName: '정면', frontSub: '홈 쪽에서',
    side: { file: 'bb_pitching-side.mp4', poster: 'bb_pitching-side.jpg' },
    front: { file: 'bb_pitching-front.mp4', poster: 'bb_pitching-front.jpg' },
    note: NOTE,
    marks: [{ t: 1.0, label: '균형' }, { t: 1.8, label: '착지' }, { t: 2.55, label: '마무리' }],
    points: [
      { t: 1.0, view: 'side', title: '축발로 한 발 서서 균형', body: '앞다리를 들 때 축발(오른발) 무릎을 살짝 굽히고 한 발로 1초 버틸 수 있을 만큼 균형을 잡아요.', miss: '다리를 들며 몸이 홈 쪽으로 먼저 쏠리면 팔이 따라오지 못해요.' },
      { t: 1.0, view: 'front', title: '무릎은 허리 높이, 머리는 축발 위', body: '든 무릎은 허리 높이까지, 머리는 축발 바로 위에 둬요. 정면에서 봤을 때 몸이 기울지 않아야 해요.', miss: '머리가 뒤나 옆으로 기울면 착지 방향이 흔들려요.' },
      { t: 1.8, view: 'front', title: '앞발은 홈 쪽으로 똑바로 착지', body: '앞발을 홈을 향해 일직선으로 내딛고 발끝도 홈을 가리켜요. 딛는 순간까지 가슴은 아직 옆을 보고 있어요.', miss: '앞발이 옆으로 빠지면 공이 한쪽으로 쏠리고, 몸이 일찍 열려 힘이 새요.' },
      { t: 2.06, view: 'side', title: '코킹: 착지 후 팔을 뒤로 젖히기', body: '앞발이 닿을 때 팔꿈치는 어깨 높이의 L자예요. 골반이 돌기 시작하면 팔꿈치는 그 높이를 지킨 채 아래팔이 뒤로 눕듯이 젖혀져요(최대 외회전). 이 젖힘이 다시 풀리며 공이 앞으로 나가요.', miss: '팔을 젖히지 않고 바로 앞으로 밀면 구속이 안 나오고, 팔꿈치가 어깨보다 낮은 채 젖히면 어깨와 팔꿈치에 부담이 커요.' },
      { t: 2.55, view: 'side', title: '공은 앞에서 놓고 몸이 따라오기', body: '공을 최대한 앞에서 놓고, 상체가 앞으로 숙여질 때까지 따라와요. 공을 놓은 뒤에는 앞으로 튕겨 나가려는 힘을 앞다리(왼다리)로 받아 내며 무릎을 서서히 쭉 펴요. 골반은 앞발 뒤에 남기고 상체가 앞다리 위로 숙여지며 버텨요. 피니시까지 앞다리는 편 채로, 뒷발은 자연스럽게 넘어와요.', miss: '상체를 세운 채 끝내면 공에 힘이 덜 실리고 제구가 흔들려요.' },
    ],
  },
  'baseball.grounder.1': {
    duration: 5, frontName: '정면', frontSub: '공이 오는 쪽에서',
    side: { file: 'bb_grounder-side.mp4', poster: 'bb_grounder-side.jpg' },
    front: { file: 'bb_grounder-front.mp4', poster: 'bb_grounder-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.4, label: '준비' }, { t: 1.5, label: '낮게' }, { t: 2.15, label: '포구' }, { t: 3.1, label: '송구' }],
    points: [
      { t: 0.4, view: 'front', title: '발은 어깨보다 넓게, 무릎 굽혀 준비', body: '발을 어깨보다 넓게 벌리고 무릎을 살짝 굽혀 어느 쪽으로든 바로 움직일 수 있게 서요.', miss: '다리를 펴고 서 있으면 첫 발이 늦어요.' },
      { t: 1.6, view: 'side', title: '엉덩이를 낮추고 등은 평평하게', body: '공 앞에 와서 엉덩이를 뒤로 빼며 낮추고, 등은 바닥과 비스듬히 평평하게 둬요. 무릎만 굽히는 게 아니에요.', miss: '허리만 숙이고 엉덩이가 높으면 글러브가 바닥까지 못 가요.' },
      { t: 1.6, view: 'front', title: '글러브는 다리 앞 바닥에, 입을 벌려', body: '글러브를 두 발 사이 앞쪽 바닥에 대고 입을 공 쪽으로 활짝 벌려요. 내려놓고 기다리는 거예요.', miss: '글러브를 위에서 내리꽂으면 공이 그 밑으로 빠져요.' },
      { t: 2.12, view: 'side', title: '맨손으로 덮어 두 손으로', body: '공이 글러브에 들어오는 순간 맨손으로 위를 덮어 공이 튀어 나가지 않게 해요.', miss: '한 손으로만 받으면 공이 글러브에서 튀어 나와요.' },
      { t: 2.6, view: 'side', title: '배꼽 앞으로 당기며 던질 준비', body: '잡은 공을 두 손째 배꼽 앞으로 당기며 일어나고, 바로 옆으로 서서 던질 자세를 만들어요.', miss: '잡고 나서 공을 보며 멈추면 송구가 늦어요.' },
    ],
  },
  'baseball.fly_ball.1': {
    duration: 5, frontName: '정면', frontSub: '홈 쪽에서',
    side: { file: 'bb_fly_ball-side.mp4', poster: 'bb_fly_ball-side.jpg' },
    front: { file: 'bb_fly_ball-front.mp4', poster: 'bb_fly_ball-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.7, label: '달리기' }, { t: 1.6, label: '자리' }, { t: 2.6, label: '포구' }, { t: 3.4, label: '송구' }],
    points: [
      { t: 0.7, view: 'side', title: '공이 뜨면 먼저 낙하지점으로', body: '공을 따라 천천히 가지 말고, 떨어질 곳(바닥의 그림자)을 정해 먼저 뛰어가요. 뛰는 동안 글러브는 내려 둬요.', miss: '글러브를 들고 뛰면 느려지고, 공만 보며 천천히 가면 늦어요.' },
      { t: 1.6, view: 'side', title: '공보다 한 걸음 뒤에서 기다리기', body: '떨어질 곳보다 한 걸음 뒤에 서서 기다려요. 앞으로 나오며 잡아야 공이 머리 뒤로 넘어가지 않아요.', miss: '떨어질 곳 바로 아래나 앞에 서면 공이 머리 뒤로 넘어가요.' },
      { t: 2.6, view: 'front', title: '이마 위, 눈높이에서 잡기', body: '글러브를 이마 위 조금 앞에 들고, 글러브 너머로 공을 끝까지 보며 잡아요.', miss: '허리 높이에서 받으면 공에서 눈이 떨어지고 놓치기 쉬워요.' },
      { t: 2.6, view: 'side', title: '맨손을 대고 두 손으로', body: '맨손을 글러브 옆에 대고 있다가 공이 들어오면 바로 덮어요. 공을 꺼내기도 빨라져요.', miss: '한 손으로만 잡으면 공이 튀어 나오고 송구도 늦어요.' },
      { t: 3.4, view: 'side', title: '잡으면서 앞으로, 바로 던지기', body: '잡는 순간 앞발을 내딛고, 공을 귀 옆으로 가져오며 옆으로 서서 바로 던질 자세를 만들어요.', miss: '잡고 제자리에 멈추면 주자가 한 베이스 더 가요.' },
    ],
  },
  'basketball.jump_shot.1': {
    duration: 5, frontName: '정면', frontSub: '림 쪽에서',
    side: { file: 'bk_jump_shot-side.mp4', poster: 'bk_jump_shot-side.jpg' },
    front: { file: 'bk_jump_shot-front.mp4', poster: 'bk_jump_shot-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.8, label: '무릎' }, { t: 1.45, label: '릴리스' }, { t: 2.1, label: '착지' }],
    points: [
      { t: 0.4, view: 'side', title: '무릎 살짝 굽히고 공은 슈팅 포켓에', body: '발은 어깨너비, 오른발을 반 발 앞에 두고 무릎을 살짝 굽혀요. 공은 오른쪽 가슴 앞(슈팅 포켓)에 두 손으로 잡아요.', miss: '공을 몸 한가운데나 머리 위에서 시작하면 슛 동작이 길어지고 매번 달라져요.' },
      { t: 1.15, view: 'side', title: '무릎을 펴며 점프와 함께 공을 올리기', body: '무릎을 굽혔다 펴는 힘으로 뛰어오르며, 그 흐름 그대로 공을 이마 위로 올려요. 다리와 팔이 따로 놀지 않게 한 번에 이어져요.', miss: '점프한 다음에 공을 올리면 하체 힘이 공에 전해지지 않아 팔로만 던지게 돼요.' },
      { t: 1.32, view: 'front', title: '팔꿈치는 림 쪽, 약 90°', body: '공을 올리는 동안 오른팔은 옆으로 빠지지 않고 어깨에서 림까지 일직선 위로 올라와요. 셋 포인트에서 오른 팔꿈치는 공 바로 아래에서 림을 가리키고, 팔은 약 80~90°로 접혀 있어요. 왼손은 공 옆을 받치기만 해요.', miss: '팔꿈치가 바깥으로 벌어지면 공이 옆으로 휘어요.' },
      { t: 1.45, view: 'side', title: '점프 꼭대기에서 릴리스', body: '가장 높이 올라간 순간 팔을 위·앞으로 뻗으며 손목을 꺾어 공을 놓아요. 무릎 펴기 → 점프 → 릴리스 순서가 끊기지 않게 이어져요.', miss: '내려오면서 던지면 힘이 모자라 공이 짧게 떨어져요.' },
      { t: 2.0, view: 'side', title: '팔로스루 유지, 제자리 착지', body: '공을 놓은 손은 손목을 꺾은 채 림 쪽으로 뻗어 두고, 뛰어오른 자리에 두 발로 내려와요.', miss: '앞이나 옆으로 날아가며 착지하면 몸이 흔들려 슛이 들쭉날쭉해요.' },
    ],
  },
  'basketball.layup.1': {
    duration: 5, frontName: '대각선', frontSub: '앞 왼쪽에서',
    side: { file: 'bk_layup-side.mp4', poster: 'bk_layup-side.jpg' },
    front: { file: 'bk_layup-front.mp4', poster: 'bk_layup-front.jpg' },
    note: NOTE,
    marks: [{ t: 1.0, label: '하나' }, { t: 1.35, label: '둘' }, { t: 1.7, label: '터치' }, { t: 2.2, label: '착지' }],
    points: [
      { t: 1.0, view: 'side', title: '마지막 드리블 후 두 손으로 모으며 오른발 하나', body: '드리블로 다가와 마지막 공을 두 손으로 가슴 쪽에 모으면서 오른발을 디뎌요. 이게 첫 걸음이에요.', miss: '공을 모은 뒤 걸음을 세 번 이상 디디면 트래블링이에요.' },
      { t: 1.35, view: 'side', title: '왼발 둘, 짧게 딛고 위로', body: '두 번째 걸음은 왼발로 짧고 힘 있게 디뎌 앞이 아니라 위로 뛰어올라요.', miss: '두 번째 걸음을 길게 디디면 앞으로 날아가 림 밑을 지나쳐요.' },
      { t: 1.55, view: 'front', title: '오른 무릎은 위로, 공은 오른손 위로', body: '왼발로 뛰어오르며 오른 무릎을 끌어올리고, 공은 오른손바닥 위에 올리고 팔을 거의 편 채 어깨에서부터 크게 들어 올려요. 왼손은 들어 올리는 초반까지만 받쳐요.', miss: '무릎을 들지 않으면 높이가 안 나오고 몸이 흔들려요.' },
      { t: 1.7, view: 'side', title: '가장 높은 곳에서 손끝으로 백보드에 살짝', body: '가장 높이 올라간 순간 팔을 뻗어 손끝으로 공을 백보드의 네모 칸 위쪽 모서리에 살짝 올려놓아요. 세게 던지지 않아요.', miss: '점프슛처럼 팔꿈치를 접었다 펴며 밀면 공이 세게 나가 백보드에서 튕겨 나와요.' },
      { t: 2.2, view: 'side', title: '두 발로 균형 있게 착지', body: '공을 놓은 뒤 두 발로 동시에 내려와 무릎을 굽혀 충격을 받아요.', miss: '한 발로 내려오면 발목을 다치기 쉬워요.' },
    ],
  },
  'basketball.chest_pass.1': {
    duration: 5, frontName: '정면', frontSub: '받는 쪽에서',
    side: { file: 'bk_chest_pass-side.mp4', poster: 'bk_chest_pass-side.jpg' },
    front: { file: 'bk_chest_pass-front.mp4', poster: 'bk_chest_pass-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.5, label: '잡기' }, { t: 1.3, label: '스텝' }, { t: 1.85, label: '밀기' }],
    points: [
      { t: 0.5, view: 'front', title: '엄지가 뒤로 오게 가슴 앞에', body: '두 손으로 공 옆을 감싸 쥐고, 엄지가 공 뒤쪽에서 서로 마주 보게 해요. 공은 가슴 바로 앞에 둬요.', miss: '손바닥으로 공을 감싸면 손가락 힘을 못 써서 패스가 약해요.' },
      { t: 1.0, view: 'side', title: '팔꿈치는 몸 옆에', body: '팔꿈치를 몸 옆에 가볍게 붙여 두면 공을 곧게 밀어낼 수 있어요.', miss: '팔꿈치가 옆으로 벌어지면 공이 휘거나 뜨게 돼요.' },
      { t: 1.3, view: 'side', title: '받는 쪽으로 한 발 내딛기', body: '패스하는 방향으로 한 발 내딛으며 체중을 앞으로 옮겨요. 이 힘이 패스 속도가 돼요.', miss: '제자리에서 팔로만 밀면 공이 느리고 짧아요.' },
      { t: 1.55, view: 'side', title: '팔을 끝까지 밀어 주기', body: '공을 가슴 높이 그대로 곧게 밀어내며 팔을 끝까지 쭉 펴요.', miss: '팔을 덜 펴고 놓으면 공이 떠서 느리게 가요.' },
      { t: 1.85, view: 'front', title: '엄지는 아래로, 손바닥은 밖으로', body: '공을 놓은 뒤 엄지가 아래를 향하고 손바닥이 바깥을 보게 손목을 틀어 마무리해요.', miss: '손목을 틀지 않으면 회전이 없어 받는 사람이 잡기 어려워요.' },
    ],
  },
  'basketball.one_hand_dribble.1': {
    duration: 5, frontName: '정면', frontSub: '수비 쪽에서',
    side: { file: 'bk_one_hand_dribble-side.mp4', poster: 'bk_one_hand_dribble-side.jpg' },
    front: { file: 'bk_one_hand_dribble-front.mp4', poster: 'bk_one_hand_dribble-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.1, label: '터치' }, { t: 0.73, label: '바닥' }, { t: 1.36, label: '보호' }],
    points: [
      { t: 0.6, view: 'side', title: '무릎 굽혀 자세는 낮게', body: '발은 어깨보다 조금 넓게, 무릎을 굽히고 상체를 살짝 숙여 자세를 낮춰요. 공이 튀는 높이도 자연스럽게 낮아져요.', miss: '다리를 펴고 서서 치면 공이 높게 튀어 수비에게 뺏기기 쉬워요.' },
      { t: 0.1, view: 'side', title: '손가락 끝으로 눌러 주기', body: '손바닥이 아니라 손가락 끝과 마디로 공을 바닥 쪽으로 눌러 줘요. 공이 올라올 때는 손이 공 위에서 기다렸다가 부드럽게 받아요.', miss: '손바닥으로 때리면 공 조절이 안 되고 튀는 방향이 매번 달라져요.' },
      { t: 0.31, view: 'front', title: '공은 몸 옆 조금 앞, 허리 아래', body: '공은 드리블하는 손 쪽 발 옆, 조금 앞에 튀겨요. 손에 닿는 높이는 허리보다 낮게 유지해요.', miss: '몸 정면 앞에서 튀기면 수비 손에 가깝고, 발에 걸리기도 해요.' },
      { t: 1.0, view: 'side', title: '시선은 공이 아니라 앞', body: '공은 손의 감각으로 다루고, 눈은 앞쪽 수비와 동료를 봐요.', miss: '공을 내려다보면 패스할 곳도, 다가오는 수비도 보지 못해요.' },
      { t: 1.36, view: 'front', title: '반대 팔로 공 보호', body: '드리블하지 않는 왼팔은 팔꿈치를 굽혀 몸 앞에 들고, 수비와 공 사이를 막아요.', miss: '빈 팔을 늘어뜨리면 수비가 공에 손을 뻗기 쉬워요.' },
    ],
  },
  'basketball.two_hand_dribble.1': {
    duration: 5, frontName: '정면', frontSub: '수비 쪽에서',
    side: { file: 'bk_cross_dribble-side.mp4', poster: 'bk_cross_dribble-side.jpg' },
    front: { file: 'bk_cross_dribble-front.mp4', poster: 'bk_cross_dribble-front.jpg' },
    note: NOTE,
    marks: [{ t: 0.66, label: '①' }, { t: 1.38, label: '②' }, { t: 2.1, label: '③' }, { t: 2.82, label: '④' }],
    points: [
      { t: 0.3, view: 'front', title: '두 발은 넓게, 자세는 낮게', body: '발을 어깨보다 넓게 벌리고 무릎을 굽혀 낮게 앉아요. 공이 몸 앞을 오가는 길이 넓어져요.', miss: '발을 좁게 서면 넘기는 공이 발에 걸려요.' },
      { t: 0.48, view: 'front', title: '한 손에 두 번, 그다음 넘기기', body: '오른손으로 두 번 튀긴 뒤 왼손으로 넘기고, 왼손으로 두 번 튀긴 뒤 다시 오른손으로 넘겨요. 이렇게 교차를 네 번 해요.', miss: '박자를 세지 않고 아무 때나 넘기면 리듬이 깨져 공을 놓쳐요.' },
      { t: 0.66, view: 'front', title: '넘길 땐 무릎 아래로 V자', body: '넘기는 공은 몸 한가운데 앞 바닥을 찍고 반대 손으로 올라가요. 무릎 아래로 낮고 빠르게 V자를 그려요.', miss: '넘기는 공이 높으면 수비 손에 걸리고 시간도 오래 걸려요.' },
      { t: 0.84, view: 'front', title: '받는 손은 공 위에서 기다리기', body: '받는 손은 공이 올라오는 자리 위에 미리 가 있다가, 손가락으로 받아 바로 아래로 눌러 줘요.', miss: '손이 늦게 가면 공이 너무 높이 튀어 올라 다음 드리블이 늦어요.' },
      { t: 2.1, view: 'side', title: '시선은 앞, 리듬은 일정하게', body: '공을 보지 않고 앞을 보며, 같은 박자로 튀겨요. 몸은 드리블하는 손 쪽으로 살짝 실려요.', miss: '공을 내려다보며 치면 실전에서 주변을 볼 수 없어요.' },
    ],
  },
};
const clipOf = (key) => {
  const c = CLIPS[key];
  if (!c) return null;
  const url = (f) => `/lessons/${f}`;
  return { ...c, side: { src: url(c.side.file), poster: url(c.side.poster) }, front: { src: url(c.front.file), poster: url(c.front.poster) } };
};

// 체크포인트를 설명하는 편 번호가 기본(2, 3, 4편)과 다른 기술만 적는다.
const LESSON_NOS = { 'baseball.overhand_throw': [2, 3, 4] };

// 목록에서 기술을 고를 때 보여 주는, 연습하다 겪는 문제
const HOOKS = {
  'soccer.inside_pass': '패스가 자꾸 뜰 때',
  'soccer.instep_kick': '슛에 힘이 안 실릴 때',
  'soccer.inside_trap': '받은 공이 멀리 튈 때',
  'soccer.outside_dribble': '몰던 공이 발에서 멀어질 때',
  'soccer.scissors': '수비가 속지 않을 때',
  'baseball.batting': '헛스윙이 많을 때',
  'baseball.overhand_throw': '던진 공이 자꾸 빗나갈 때',
  'baseball.pitching': '던질 때 몸이 흔들릴 때',
  'baseball.grounder': '땅볼이 가랑이로 빠질 때',
  'baseball.fly_ball': '뜬공이 머리 뒤로 넘어갈 때',
  'basketball.jump_shot': '슛이 자꾸 짧거나 옆으로 갈 때',
  'basketball.layup': '레이업이 세게 튕겨 나올 때',
  'basketball.chest_pass': '패스가 느리게 뜰 때',
  'basketball.one_hand_dribble': '공이 자꾸 높이 튈 때',
  'basketball.two_hand_dribble': '방향을 바꾸다 뺏길 때',
};

const NOTICES = {
  'baseball.overhand_throw': '던지기 전에 몸을 풀고, 팔이나 어깨가 아프면 바로 멈춰 주세요.',
  'baseball.pitching': '투구 수를 정해 두고 쉬어 가며 던져 주세요. 성장기 청소년은 더 적게 던집니다. 팔꿈치나 어깨가 아프면 바로 중단합니다.',
};

export const SKILLS = Object.entries(RAW).flatMap(([sport, list]) =>
  list.map(([key, name, ai, checkpoints]) => {
    const id = `${sport}.${key}`;
    const titles = LESSON_TITLES[id];
    return {
      id,
      sport,
      name,
      hook: HOOKS[id],
      ai,
      notice: NOTICES[id] ?? null,
      camera: ai ? { view: '측면', distance: '3m', rule: '전신이 화면 안에' } : null,
      // 체크포인트 하나를 강의 설명 포인트와 채점 기준이 함께 사용한다.
      checkpoints: checkpoints.map((label, i) => ({
        id: `cp${i + 1}`,
        label,
        range: RANGES[`${id}.${i}`] ?? null,
        lessonNo: LESSON_NOS[id]?.[i] ?? i + 2,
      })),
      lessons: titles.map((title, i) => ({ no: i + 1, title, cards: (CARDS[`${id}.${i + 1}`] ?? []).map((c) => ({ src: `/lessons/${c.file}`, caption: c.caption })), clip: clipOf(`${id}.${i + 1}`) })),
    };
  }),
);

export const findSkill = (id) => SKILLS.find((s) => s.id === id);

export const PLANS = {
  free: { name: '무료', monthly: 0, analyses: 2, allLessons: false, profiles: 1, report: false },
  basic: { name: '베이직', monthly: 9900, analyses: 8, allLessons: true, profiles: 1, report: false },
  pro: { name: '프로', monthly: 19900, analyses: 30, allLessons: true, profiles: 1, report: true },
};

// 연간 결제는 2개월분 할인
export const yearlyPrice = (plan) => PLANS[plan].monthly * 10;

export const VIDEO = {
  maxBytes: 30 * 1024 * 1024, // Cloud Run 요청 한도(32MB) 안
  days: 90, perUserPerDay: 5, totalPerDay: 100,
  types: ['video/mp4', 'video/quicktime', 'video/webm'],
};

export const COACH_REVIEW = { price: 15000, coachShare: 0.6, hours: 48 };
export const CLUB_LICENSE = { monthly: 99000, seats: 30 };
