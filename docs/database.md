# DB 설계

스키마는 [db/migrations/](../db/migrations/)의 파일을 번호 순서로 적용한 결과입니다. 변경할 때는 새 파일을 추가합니다. 서버는 [lib/store-pg.js](../lib/store-pg.js)로 이 DB를 씁니다. 공개 데모는 [lib/store-memory.js](../lib/store-memory.js)를 쓰며, 두 파일의 메서드는 같아야 합니다. 업무 규칙은 [lib/api.js](../lib/api.js) 한 곳에 있습니다.

## 관계

```mermaid
erDiagram
  users ||--o{ sessions : "로그인"
  users ||--o{ profiles : "본인"
  users ||--o{ monthly_usage : "월 사용량"
  users ||--o{ teams : "클럽 계정"
  teams |o--o{ profiles : "소속"
  teams ||--o{ assignments : "과제"
  profiles ||--o{ consent_events : "동의 이력"
  profiles ||--o{ lesson_progress : "진도"
  profiles ||--o{ submissions : "연습 기록"
  submissions ||--o| coach_reviews : "코치 리뷰"
  users |o--o{ coach_reviews : "답변 코치"
```

## 테이블

| 테이블 | 내용 |
| --- | --- |
| `users` | 회원, 코치, 클럽 계정과 요금제, 이메일 인증 시각 |
| `email_tokens` | 이메일 인증·비밀번호 재설정 링크 (토큰은 해시, 한 번만 사용) |
| `sessions` | 로그인 세션 (토큰의 해시만 저장) |
| `profiles` | 회원의 연습 프로필. 소속 팀과 현재 동의 상태 (`guardian_consent_at`은 14세 이상 전용으로 바뀌기 전 기록에만 값이 있음) |
| `consent_events` | 동의·철회 이력 |
| `lesson_progress` | 완료한 강의 |
| `submissions` | 연습 기록과 분석 결과 |
| `monthly_usage` | 월간 분석 사용 횟수 |
| `coach_reviews` | 리뷰 요청, 답변, 정산액 |
| `teams`, `assignments` | 클럽 팀과 과제 |
| `videos` | 코치 리뷰 영상의 저장 위치와 삭제 예정일 |
| `rate_limits` | 로그인 시도 횟수 (이메일·IP는 해시) |
| `schema_migrations` | 적용한 마이그레이션 |

## 설계 결정

- **기술·요금제는 DB에 넣지 않습니다.** 체크포인트 명세 파일이 원본이라는 사업계획 방향을 따릅니다. `skill_id`는 `basketball.jump_shot` 같은 문자열입니다.
- **분석 결과는 `jsonb`로 보관합니다.** 명세가 바뀌어도 과거 기록은 채점 당시 그대로 남습니다.
- **삭제는 연쇄 삭제입니다.** 계정이나 프로필을 지우면 딸린 데이터가 함께 지워집니다.
- **서울 날짜 기준**으로 월 사용량과 나이를 계산합니다.

## 서버 코드가 지켜야 할 것

DB 제약만으로 막지 못하는 규칙입니다.

| 규칙 | 방법 |
| --- | --- |
| 월 분석 한도 | `monthly_usage`를 한 문장으로 증가시키며 한도를 확인하고, 기록 저장과 같은 트랜잭션에 둠 (실제 분석을 한 때에만 차감) |
| 요금제별 프로필 수 | `users` 행을 잠근 뒤 확인 |
| 팀 정원 30명 | `teams` 행을 잠근 뒤 확인 |
| 본인 데이터만 접근 | 모든 조회에 `user_id` 또는 `owner_id` 조건 |
| 담당 종목만 리뷰 | `coach_sport`와 `skill_id`의 종목 비교 |
| 프로필 소유자는 회원 계정 | 역할 확인 |

## 아직 정하지 않은 것

- **동의 이력 보존:** 지금은 프로필을 지우면 이력도 지워집니다. 법적으로 남겨야 하는지 검토가 필요합니다.
- **결제·정산 기록:** 실결제를 붙일 때 추가합니다. 거래 기록과 코치 정산은 계정 삭제 후에도 보관해야 하므로 연쇄 삭제에서 제외해야 합니다.
