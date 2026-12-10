# 폼업 FormUp — MVP

사업계획서의 "보고 → 따라 하고 → 채점받고 → 다시 연습" 흐름을 확인하기 위한 웹·모바일 겸용 버전입니다. 영상과 자세 분석은 아직 없습니다.

## 실행

Node 20 이상이 필요합니다.

```
npm install
npm start    # http://localhost:3000
npm test
```

데이터베이스는 PostgreSQL입니다.

- **개발:** 따로 설치할 것 없이 내장 PostgreSQL(PGlite)을 씁니다. 데이터는 사용자 폴더의 `.formup/db`에 저장되며, 폴더를 지우면 초기화됩니다. 서버는 한 번에 하나만 실행하세요.
- **PostgreSQL 서버:** `DATABASE_URL` 환경 변수를 설정하고 `npm run db:migrate` 후 `npm start`. 접속 문자열은 저장소에 커밋하지 않습니다. 원격 DB는 인증서를 확인하는 SSL로만 접속합니다. Supabase는 Database 설정의 SSL Configuration에서 인증서를 받아 `db/ca.crt`로 저장하세요. 데모 계정은 만들지 않습니다.

## 배포된 서버

https://formup-982138836276.asia-northeast3.run.app (Cloud Run 서울, DB는 Supabase) — **시험용입니다. 실제 개인정보를 넣지 마세요.**

GitHub에 push해도 서버에는 반영되지 않습니다. 다시 배포하려면:

```powershell
gcloud.cmd run deploy formup --source . --region asia-northeast3
```

`db/migrations/`를 바꿨다면 배포 전에 `npm.cmd run db:migrate`를 먼저 실행합니다.

배포가 끝나면 서버가 저장소와 같은 내용을 내보내는지 확인합니다(앱 캐시 버전, 영상·사진 파일, 영상 구간 요청). 다르면 문제를 적고 종료 코드 1로 끝납니다.

```powershell
npm.cmd run verify:deploy
```

## 코치·클럽 계정 만들기 (배포 서버)

공개 가입으로는 만들 수 없습니다. DB 접속 권한이 있는 관리자가 실행합니다.

```powershell
$env:DATABASE_URL = gcloud.cmd secrets versions access latest --secret=formup-db-url
npm.cmd run staff:create
```

끝나면 터미널을 닫아 접속 문자열을 지웁니다. 계정 삭제 명령은 아직 없습니다.

## 이메일 인증과 비밀번호 재설정

메일 설정이 없으면 두 기능은 화면에 나타나지 않습니다. 설정하면 인증하지 않은 회원은 코치 리뷰 신청과 클럽 참여를 할 수 없습니다.
개발 환경에서 설정이 없으면 메일 내용을 터미널에 출력합니다.

| 환경 변수 | 내용 |
| --- | --- |
| `BREVO_API_KEY` 또는 `RESEND_API_KEY` | 메일 업체의 API 키. Secret Manager 에 둡니다. |
| `MAIL_FROM` | 업체에서 확인받은 보내는 주소 |
| `APP_URL` | 메일 링크에 쓸 서비스 주소 |

- Resend 는 직접 소유한 도메인을 확인해야 다른 사람에게 보낼 수 있습니다. 도메인이 없으면 Brevo 의 발신 주소 확인을 씁니다(스팸함으로 갈 수 있음).
- 재설정 링크는 30분, 인증 링크는 24시간 유효하며 한 번만 쓸 수 있습니다. 서비스 전체 발송은 하루 200통까지입니다.

```powershell
npm.cmd run db:migrate   # 004_email.sql
# 콘솔의 Secret Manager 에서 formup-mail-key 를 만들고 API 키를 넣은 뒤
gcloud.cmd secrets add-iam-policy-binding formup-mail-key --member="serviceAccount:982138836276-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
gcloud.cmd run deploy formup --source . --region asia-northeast3 --update-secrets=BREVO_API_KEY=formup-mail-key:latest --update-env-vars="MAIL_FROM=보내는주소,APP_URL=https://formup-982138836276.asia-northeast3.run.app"
```

## 영상 저장

영상은 코치 리뷰를 신청한 연습에만 올리며, 올린 사람과 담당 종목 코치만 서버를 거쳐 볼 수 있습니다.

- 올린 영상은 ffmpeg 로 H.264 MP4(긴 변 1280, 30fps, 앞 60초)로 변환합니다. 소리와 위치 등 부가 정보는 지우고 원본은 저장하지 않습니다.
- ffmpeg 는 배포 이미지에 포함됩니다. 개발 PC에서는 설치하거나 `FFMPEG_PATH` 로 지정하며, 없으면 원본을 저장합니다.
- 개발: 사용자 폴더의 `.formup/videos`
- 배포: `VIDEO_BUCKET` 환경 변수의 Cloud Storage 비공개 버킷. 없으면 업로드가 꺼집니다.
- 버킷 설정: 공개 접근 차단, 90일 후 삭제하는 수명 주기 규칙(앱의 삭제가 실패할 때의 안전장치), 소프트 삭제 끄기(켜 두면 삭제한 영상이 남음)

### 버킷 만들기 (처음 한 번)

```powershell
gcloud.cmd storage buckets create gs://formup-videos-982138836276 --location=asia-northeast3 --uniform-bucket-level-access --public-access-prevention --soft-delete-duration=0
gcloud.cmd storage buckets update gs://formup-videos-982138836276 --lifecycle-file=cloud/video-lifecycle.json
gcloud.cmd storage buckets add-iam-policy-binding gs://formup-videos-982138836276 --member="serviceAccount:982138836276-compute@developer.gserviceaccount.com" --role="roles/storage.objectAdmin"
gcloud.cmd run deploy formup --source . --region asia-northeast3 --update-env-vars=VIDEO_BUCKET=formup-videos-982138836276 --memory=2Gi --cpu=2
```

배포 전에 `npm.cmd run db:migrate`를 실행합니다.

## 배포 설정

| 항목 | 내용 |
| --- | --- |
| `NODE_ENV=production` | Secure 쿠키와 HSTS 를 켜고, 프록시의 `X-Forwarded-For` 로 접속 IP를 판단합니다. HTTPS를 처리하는 프록시(Cloud Run 등) 뒤에서만 쓰세요. |
| `DATABASE_URL` | production 에서 필수 |
| DB 구조 변경 | `db/migrations/` 에 다음 번호의 파일을 추가하고 `npm run db:migrate`. 적용한 파일은 고치지 않습니다. |

시도 제한:

| 대상 | 한도 |
| --- | --- |
| 로그인 실패 | 15분에 같은 이메일·IP 5회, IP당 30회, 이메일당 50회 |
| 가입 요청 | 1시간에 IP당 20회 |
| 클럽 초대 코드 실패 | 15분에 계정당 10회, IP당 30회 |
| 삭제 전 비밀번호 확인 실패 | 15분에 계정당 5회 |

## 앱으로 쓰기

하나의 코드가 웹과 설치형 웹앱(PWA)으로 동작합니다.

- **PC**: Chrome·Edge에서 접속해 상단의 "앱 설치"를 누릅니다.
- **휴대폰에서 화면 확인**: 같은 와이파이에서 `HOST=0.0.0.0` 으로 실행하고 `http://PC의-IP:3000` 에 접속합니다. 데모 계정은 삭제됩니다. 신뢰할 수 있는 네트워크에서만 쓰고, 실제 개인정보는 넣지 마세요.
  - PowerShell: `$env:HOST='0.0.0.0'; npm start`
- **휴대폰에 설치**: HTTPS 주소로 배포해야 합니다. Android는 "앱 설치", iPhone은 Safari의 공유 → "홈 화면에 추가"를 씁니다.

## GitHub Pages 데모

`main`에 push하면 Actions가 정적 데모를 배포합니다. 서버 대신 브라우저에서 API를 실행하며(`pages/`), 데이터는 각자의 브라우저에만 저장됩니다. 기기 간 공유와 보안이 없는 시연용입니다.

## 데모 계정 (비밀번호 `demo1234`)

| 역할 | 이메일 |
| --- | --- |
| 종목별 코치 | coach.soccer@demo.kr, coach.baseball@demo.kr, coach.basketball@demo.kr |
| 클럽 코치 | club@demo.kr |

일반 회원(만 14세 이상 본인)은 화면에서 직접 가입합니다.

## 구현한 것

- 3종목 15개 기술, 기술별 강의 6편 목록과 체크포인트
- 가입·로그인, 만 14세 이상 본인 가입 (가입하면 본인 프로필 생성)
- 요금제별 제한 (강의 잠금), 연간 결제 표시
- 계정 관리에서 비밀번호 변경 (다른 기기는 로그아웃)
- 영상 업로드는 계정당 하루 5번, 서비스 전체 하루 100번까지
- 월 분석 횟수는 AI 분석이 구현된 뒤부터 차감. 그 전까지 연습 기록은 계정당 하루 20건
- 연습 기록, 진도, 주간 리포트(프로)
- 코치 리뷰 신청·답변·정산액 계산
- 클럽 팀 생성, 초대 코드, 과제 배정, 선수 진도 확인
- 코치 리뷰용 영상 업로드·재생·삭제 (30MB까지, 90일 보관)
- 회원 계정 삭제 (관련 데이터 포함), 개인정보처리방침 초안 화면 (`#/privacy`)
- 선택 동의 철회·재동의, 클럽 탈퇴, 프로필 삭제

## 아직 없는 것

| 항목 | 현재 상태 |
| --- | --- |
| 강의 영상, 숏폼 | 자리 표시 |
| 자세 분석 | `lib/analysis.js`가 점수 없이 `not_implemented` 반환 |
| 성장 그래프, 이전 영상 비교 | 자리 표시 |
| LLM 피드백 문장 | 없음 |
| 실제 결제 (구독, 리뷰, 클럽 라이선스) | 모의 처리. 클럽 라이선스는 과금 단계 자체가 없음 |
| 얼굴 흐림, 30MB 넘는 영상 업로드 | 없음 |
| 나이 본인 인증 | 입력한 생년월일만 확인 |
| 콘텐츠 코치 2명 승인, 준비운동 의무 시청 | 없음 |
| 앱스토어·플레이스토어 앱 | 설치형 웹앱(PWA)만 있음. 스토어 출시는 Capacitor 등으로 감싸는 작업 필요 |
| 오프라인 사용 | 앱 화면 파일만 캐시. 데이터는 연결 필요 |

체크포인트 이름은 팔꿈치 각도·동작 순서(농구 점프슛)를 빼면 임시 초안입니다. 수석 코치 확인이 필요합니다.

## 실서비스 전에 필요한 것

운영 DB 연결과 백업, 이메일 인증, 나이 확인 방법 검토, 비밀번호 재설정, 데모 계정 제거, 개인정보처리방침 법률 검토와 사업자 정보 기입, 실결제 도입 시 거래 기록 법정 보관.

## 구조

```
server.js          HTTP 서버
lib/catalog.js     종목·기술·체크포인트·요금제
lib/api.js         API와 업무 규칙
lib/analysis.js    자세 분석 연결 지점 (미구현)
lib/store-pg.js    PostgreSQL 저장 (서버)
lib/store-memory.js 메모리 저장 (공개 데모)
db/migrations/     테이블 정의 (설명: docs/database.md)
public/            화면
test/              API 테스트
```
