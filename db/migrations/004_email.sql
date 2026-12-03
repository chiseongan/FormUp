-- 이메일 인증과 비밀번호 재설정
alter table users add column email_verified_at timestamptz;

create table email_tokens (
  token_hash text primary key,          -- 토큰 원문은 저장하지 않는다
  user_id    uuid not null references users on delete cascade,
  kind       text not null check (kind in ('verify', 'reset')),
  expires_at timestamptz not null,
  unique (user_id, kind)                -- 종류마다 마지막에 보낸 링크만 유효하다
);
alter table email_tokens enable row level security;
