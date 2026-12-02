-- 첫 스키마 (PostgreSQL 15 이상). 설명은 docs/database.md
-- 적용한 마이그레이션 파일은 고치지 않고, 다음 번호의 파일을 추가한다.
-- 종목·기술·체크포인트·요금제는 코드(lib/catalog.js)가 원본이므로 테이블을 두지 않는다.
create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email)),
  password_hash text not null,
  name          text not null check (char_length(name) between 1 and 30),
  role          text not null default 'member' check (role in ('member', 'coach', 'club')),
  coach_sport   text check (coach_sport in ('soccer', 'baseball', 'basketball')),
  plan          text not null default 'free' check (plan in ('free', 'basic', 'pro')),
  billing       text not null default 'monthly' check (billing in ('monthly', 'yearly')),
  created_at    timestamptz not null default now(),
  check ((role = 'coach') = (coach_sport is not null))
);

create table sessions (
  token_hash text primary key,          -- 토큰 원문은 저장하지 않는다
  user_id    uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table teams (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references users on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  code       text not null unique check (code = upper(code)),
  created_at timestamptz not null default now()
);
create index on teams (owner_id);

create table profiles (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references users on delete cascade,
  team_id               uuid references teams on delete set null,
  name                  text not null check (char_length(name) between 1 and 20),
  birth_date            date not null,
  guardian_consent_at   timestamptz,
  training_data_consent boolean not null default false,
  created_at            timestamptz not null default now(),
  -- 만들 때 만 14세 미만이면 법정대리인 동의가 있어야 한다
  check (guardian_consent_at is not null
         or birth_date <= ((created_at at time zone 'Asia/Seoul')::date - interval '14 years'))
);
create index on profiles (user_id);
create index on profiles (team_id);

-- 동의·철회 이력
create table consent_events (
  id         bigint generated always as identity primary key,
  profile_id uuid not null references profiles on delete cascade,
  kind       text not null check (kind in ('guardian', 'training_data', 'club_share')),
  granted    boolean not null,
  team_id    uuid references teams on delete set null,
  created_at timestamptz not null default now()
);
create index on consent_events (profile_id);

create table lesson_progress (
  profile_id   uuid not null references profiles on delete cascade,
  skill_id     text not null,
  lesson_no    smallint not null check (lesson_no > 0),
  completed_at timestamptz not null default now(),
  primary key (profile_id, skill_id, lesson_no)
);

create table submissions (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles on delete cascade,
  skill_id   text not null,
  reps       smallint not null check (reps between 1 and 100),
  memo       text not null default '' check (char_length(memo) <= 500),
  age_group  text not null check (age_group in ('youth', 'adult')),
  status     text not null default 'not_implemented' check (status in ('not_implemented', 'done', 'retake')),
  analysis   jsonb not null,            -- 채점 당시의 체크포인트와 점수
  created_at timestamptz not null default now()
);
create index on submissions (profile_id, created_at desc);

-- 월간 분석 사용 횟수. 프로필을 지워도 남도록 계정에 둔다.
create table monthly_usage (
  user_id  uuid not null references users on delete cascade,
  month    text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),  -- 한국 시간 기준
  analyses integer not null default 0 check (analyses >= 0),
  primary key (user_id, month)
);

create table coach_reviews (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references submissions on delete cascade,
  price         integer not null check (price >= 0),
  requested_at  timestamptz not null default now(),
  due_at        timestamptz not null,
  coach_id      uuid references users on delete set null,
  comment       text check (char_length(comment) <= 1000),
  answered_at   timestamptz,
  payout        integer check (payout between 0 and price),
  check (num_nulls(comment, answered_at, payout) in (0, 3))
);

create table assignments (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references teams on delete cascade,
  skill_id   text not null,
  created_at timestamptz not null default now()
);
create index on assignments (team_id);

-- Supabase는 public 테이블을 자체 API로 노출한다. 정책 없이 RLS를 켜서 그 경로를 막고,
-- 테이블 소유자로 접속하는 우리 서버만 읽고 쓴다.
alter table users enable row level security;
alter table sessions enable row level security;
alter table teams enable row level security;
alter table profiles enable row level security;
alter table consent_events enable row level security;
alter table lesson_progress enable row level security;
alter table submissions enable row level security;
alter table monthly_usage enable row level security;
alter table coach_reviews enable row level security;
alter table assignments enable row level security;
