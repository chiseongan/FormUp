-- 로그인 시도 제한. key 는 이메일·IP 를 해시한 값이다.
create table rate_limits (
  key      text primary key,
  attempts integer not null check (attempts >= 0),
  reset_at timestamptz not null
);
alter table rate_limits enable row level security;
