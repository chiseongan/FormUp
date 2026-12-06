-- 경력 선택지에 대학·실업·프로 선수 출신을 더한다.
alter table profiles drop constraint profiles_career_check;
alter table profiles add constraint profiles_career_check
  check (career in ('none', 'hobby', 'elementary', 'middle', 'high', 'college'));
