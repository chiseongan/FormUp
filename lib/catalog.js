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
    ['free_throw', '자유투', true, ['발 위치', '팔로스루 유지']],
    ['layup', '레이업', true, ['두 걸음 리듬', '손끝 마무리']],
    ['chest_pass', '체스트 패스', false, ['손 모양', '팔 뻗기']],
    ['crossover', '크로스오버 드리블', false, ['낮은 드리블', '방향 전환']],
  ],
};

// 계획서에 수치가 있는 항목만 범위를 넣는다. 나머지는 수석 코치 승인 대기.
const RANGES = {
  'basketball.jump_shot.0': { youth: [80, 100], adult: [85, 95] },
};

const LESSON_TITLES = [
  '준비 자세 이해하기', '핵심 동작 나눠 보기', '체크포인트 집중',
  '자주 하는 실수', '혼자 하는 드릴', '실전에 연결하기',
];

// 기술에 맞춘 커리큘럼이 정해진 기술만 적는다. 나머지는 공통 제목을 쓴다.
// lessonNos: 체크포인트 순서대로 설명하는 강의 편 번호
const CURRICULUM = {
  'baseball.overhand_throw': {
    titles: [
      '공 잡는 법과 옆으로 서기', '스텝: 발로 목표 가리키기', '팔: 큰 L자 만들기',
      '몸: 회전과 팔로스루', '혼자 하는 드릴 4가지', '실전 연결: 캐치볼과 잡고 던지기',
    ],
    lessonNos: [2, 3, 4],
  },
};

const NOTICES = {
  'baseball.overhand_throw': '던지기 전에 몸을 풀고, 팔이나 어깨가 아프면 바로 멈추고 어른께 말해 주세요.',
  'baseball.pitching': '유소년은 연령별 투구 수 제한을 지켜 주세요. 팔꿈치나 어깨가 아프면 바로 중단합니다.',
};

export const SKILLS = Object.entries(RAW).flatMap(([sport, list]) =>
  list.map(([key, name, ai, checkpoints]) => {
    const id = `${sport}.${key}`;
    const titles = CURRICULUM[id]?.titles ?? LESSON_TITLES;
    return {
      id,
      sport,
      name,
      ai,
      notice: NOTICES[id] ?? null,
      camera: ai ? { view: '측면', distance: '3m', rule: '전신이 화면 안에' } : null,
      // 체크포인트 하나를 강의 설명 포인트와 채점 기준이 함께 사용한다.
      checkpoints: checkpoints.map((label, i) => ({
        id: `cp${i + 1}`,
        label,
        range: RANGES[`${id}.${i}`] ?? null,
        lessonNo: CURRICULUM[id]?.lessonNos[i] ?? Math.min(i + 2, titles.length),
      })),
      lessons: titles.map((title, i) => ({ no: i + 1, title })),
    };
  }),
);

export const findSkill = (id) => SKILLS.find((s) => s.id === id);

export const PLANS = {
  free: { name: '무료', monthly: 0, analyses: 2, allLessons: false, profiles: 1, report: false },
  basic: { name: '베이직', monthly: 9900, analyses: 8, allLessons: true, profiles: 1, report: false },
  pro: { name: '프로', monthly: 19900, analyses: 30, allLessons: true, profiles: 2, report: true },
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
