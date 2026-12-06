// 레벨 계산. 시작 점수는 본인이 적은 수준, 이후는 실제 연습과 강의 기록으로 쌓는다.
// 레벨은 저장하지 않고 기록에서 매번 계산하므로, 기준을 바꾸면 모두에게 같은 규칙이 적용된다.
// AI 자세 분석이 열리면 분석 결과로 얻는 점수(analysisXp)를 여기에 더한다.
import { kstDay } from './time.js';

export const CAREERS = ['none', 'hobby', 'elementary', 'middle', 'high'];
const BASE = { none: 0, hobby: 60, elementary: 300, middle: 500, high: 700 };
const PER_YEAR = { none: 0, hobby: 50, elementary: 30, middle: 30, high: 30 };
const START_CAP = 1400; // 본인 신고만으로는 상급 1(Lv.7) 아래까지만 시작한다.

const TIERS = ['입문', '기초', '중급', '상급', '선수급'];
export const MAX_LEVEL = 10;
const PRACTICE_XP = 20;
const PRACTICE_PER_DAY = 3; // 하루에 점수로 세는 연습 기록
const LESSON_XP = 15;

// Lv.n 에 닿는 데 필요한 누적 점수. 높은 레벨일수록 한 단계가 멀다.
export const xpFor = (level) => 50 * level * (level - 1);

export const startXpOf = ({ career, years }) => Math.min(START_CAP, BASE[career] + Math.min(years, 10) * PER_YEAR[career]);

export const levelName = (level) => `${TIERS[Math.floor((level - 1) / 2)]} ${(level - 1) % 2 + 1}`;

export function levelOf(profile, subs, progress, skills) {
  if (!profile.sport || !profile.career) return null;
  const mine = skills.filter((k) => k.sport === profile.sport);
  const ids = new Set(mine.map((k) => k.id));
  const weekAgo = kstDay(new Date(Date.now() - 6 * 24 * 3600e3));
  const practices = subs.filter((s) => ids.has(s.skillId));
  const lessons = progress.filter((p) => ids.has(p.skillId));

  const perDay = new Map();
  for (const s of practices) perDay.set(s.day, (perDay.get(s.day) ?? 0) + 1);
  const counted = (days) => [...perDay].filter(([d]) => days(d)).reduce((n, [, c]) => n + Math.min(c, PRACTICE_PER_DAY), 0);
  const startXp = startXpOf({ career: profile.career, years: profile.years ?? 0 });
  const earnedXp = counted(() => true) * PRACTICE_XP + lessons.length * LESSON_XP;
  const xp = startXp + earnedXp;

  let level = 1;
  while (level < MAX_LEVEL && xp >= xpFor(level + 1)) level += 1;
  const floor = xpFor(level);
  const next = level < MAX_LEVEL ? xpFor(level + 1) : null;

  const weekPractices = counted((d) => d >= weekAgo);
  const weekLessons = lessons.filter((p) => p.day >= weekAgo).length;
  return {
    sport: profile.sport, career: profile.career, years: profile.years ?? 0,
    level, name: levelName(level), xp, startXp, earnedXp,
    nextXp: next, toNext: next && next - xp, pct: next ? Math.round(((xp - floor) / (next - floor)) * 100) : 100,
    week: { practices: weekPractices, practiceXp: weekPractices * PRACTICE_XP, lessons: weekLessons, lessonXp: weekLessons * LESSON_XP },
    // 기술별 연습 진행도(0~100). 본 강의와 연습 횟수로 계산한다. 자세 점수가 아니다.
    skills: mine.map((k) => {
      const done = lessons.filter((p) => p.skillId === k.id).length;
      const times = practices.filter((s) => s.skillId === k.id).length;
      return { skillId: k.id, mastery: Math.round((done / k.lessons.length) * 60 + Math.min(times, 8) * 5) };
    }),
  };
}
