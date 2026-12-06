// 실력 등급과 활동 레벨은 서로 다른 숫자다.
// - 실력 등급(루키~에이스 각 1~3, 15칸): 자세 수준. AI 측정 점수로만 오른다.
//   측정 기능이 없는 동안에는 본인이 적은 경력으로 정한 임시 등급(배치 중)만 보여 준다.
// - 활동 레벨(Lv): 얼마나 꾸준히 했나. 연습·강의 XP로 오른다. 실력과 무관하다.
// 둘 다 기록에서 매번 계산하므로 기준을 바꾸면 모두에게 같은 규칙이 적용된다.
import { kstDay } from './time.js';

export const CAREERS = ['none', 'hobby', 'elementary', 'middle', 'high', 'college'];

const TIERS = ['루키', '비기너', '아마추어', '세미프로', '에이스'];
export const gradeName = (index) => `${TIERS[Math.floor(index / 3)]} ${index % 3 + 1}`;

// 가입할 때 적은 경력으로 정하는 임시 등급 칸(0~14). 에이스는 측정과 코치 확인 뒤에만 준다.
export function startGrade({ career, years }) {
  if (career === 'hobby') return years >= 5 ? 4 : years >= 2 ? 3 : 1; // 비기너 2 / 비기너 1 / 루키 2
  return { none: 0, elementary: 5, middle: 7, high: 9, college: 11 }[career];
}
export const isVeteran = (career) => ['elementary', 'middle', 'high', 'college'].includes(career);

export const MAX_LEVEL = 50;
export const DAY_CAP = 120; // 하루에 받는 XP 상한. 반복 클릭으로 모으는 것을 막는다.
const PRACTICE_XP = 20;
const LESSON_XP = 15;
const STREAK_XP = 50; // 7일 연속 연습마다
// 다음 레벨까지 필요한 XP: 100 + 레벨 × 20. Lv.n 에 닿는 누적 XP.
export const xpFor = (level) => 100 * (level - 1) + 10 * level * (level - 1);

const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / 864e5;

export function levelOf(profile, subs, progress, skills) {
  if (!profile.sport || !profile.career) return null;
  const mine = skills.filter((k) => k.sport === profile.sport);
  const ids = new Set(mine.map((k) => k.id));
  const weekAgo = kstDay(new Date(Date.now() - 6 * 24 * 3600e3));
  const practices = subs.filter((s) => ids.has(s.skillId));
  const lessons = progress.filter((p) => ids.has(p.skillId));

  // 날마다 연습 먼저, 남은 만큼 강의. 합쳐서 하루 상한까지.
  const days = new Map();
  const at = (d) => days.get(d) ?? days.set(d, { p: 0, l: 0 }).get(d);
  for (const s of practices) at(s.day).p += 1;
  for (const l of lessons) at(l.day).l += 1;
  const daily = [...days].map(([day, { p, l }]) => {
    const practiceXp = Math.min(p * PRACTICE_XP, DAY_CAP);
    return { day, practices: p, lessons: l, practiceXp, lessonXp: Math.min(l * LESSON_XP, DAY_CAP - practiceXp) };
  });

  // 7일 연속 연습을 채운 날마다 보너스
  const bonus = [];
  const practiceDays = [...new Set(practices.map((s) => s.day))].sort();
  let run = 0;
  practiceDays.forEach((d, i) => {
    run = i > 0 && dayNumber(d) - dayNumber(practiceDays[i - 1]) === 1 ? run + 1 : 1;
    if (run % 7 === 0) bonus.push({ day: d, xp: STREAK_XP });
  });

  const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
  const recent = daily.filter((r) => r.day >= weekAgo);
  const xp = sum(daily, 'practiceXp') + sum(daily, 'lessonXp') + sum(bonus, 'xp');
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpFor(level + 1)) level += 1;
  const floor = xpFor(level);
  const next = xpFor(level + 1);

  const placed = startGrade({ career: profile.career, years: profile.years ?? 0 });
  return {
    sport: profile.sport, career: profile.career, years: profile.years ?? 0,
    // 실력 등급: 측정이 없으면 임시(배치 중)다.
    grade: { index: placed, name: gradeName(placed), placing: true, veteran: isVeteran(profile.career) },
    // 활동 레벨
    level, xp, nextXp: next, toNext: next - xp, pct: Math.round(((xp - floor) / (next - floor)) * 100),
    week: {
      practices: sum(recent, 'practices'), practiceXp: sum(recent, 'practiceXp'),
      lessons: sum(recent, 'lessons'), lessonXp: sum(recent, 'lessonXp'),
      streakXp: sum(bonus.filter((b) => b.day >= weekAgo), 'xp'),
    },
    // 기술별 연습 진행도(0~100). 본 강의와 연습 횟수로 계산한다. 자세 점수가 아니다.
    skills: mine.map((k) => {
      const done = lessons.filter((p) => p.skillId === k.id).length;
      const times = practices.filter((s) => s.skillId === k.id).length;
      return { skillId: k.id, mastery: Math.round((done / k.lessons.length) * 60 + Math.min(times, 8) * 5) };
    }),
  };
}
