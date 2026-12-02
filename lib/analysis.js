// 자세 분석 연결 지점. 아직 미구현이다.
//
// 구현할 때의 계약:
//   입력  skill(체크포인트 명세), ageGroup('youth'|'adult'), keypoints(기기에서 추출한 관절 좌표)
//   출력  { status: 'done' | 'retake', checkpoints: [{ id, label, score }], good, fix, drills }
// 점수는 LLM이 아니라 채점 엔진이 정한다. LLM은 결과를 문장으로 바꾸는 데만 쓴다.

export function analyze(skill, { ageGroup }) {
  return {
    status: 'not_implemented',
    checkpoints: skill.checkpoints.map((c) => ({
      id: c.id,
      label: c.label,
      range: c.range?.[ageGroup] ?? null,
      lessonNo: c.lessonNo,
      score: null,
    })),
  };
}
