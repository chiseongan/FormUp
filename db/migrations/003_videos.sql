-- 코치 리뷰용 영상. 파일은 비공개 저장소에 두고 여기에는 위치만 기록한다.
-- submission_id 가 비면 삭제할 영상이다. 파일을 지운 뒤에 행을 지운다.
create table videos (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid unique references submissions on delete set null,
  storage_key   text not null unique,
  content_type  text not null check (content_type in ('video/mp4', 'video/quicktime', 'video/webm')),
  size          integer not null check (size > 0),
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null
);
alter table videos enable row level security;

alter table consent_events drop constraint consent_events_kind_check;
alter table consent_events add constraint consent_events_kind_check
  check (kind in ('guardian', 'training_data', 'club_share', 'video_upload'));
