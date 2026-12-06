-- 가입할 때 적는 본인 수준(종목, 경력, 기간). 레벨은 이 값과 실제 활동으로 계산하므로 저장하지 않는다.
alter table profiles
  add column main_sport text check (main_sport in ('soccer', 'baseball', 'basketball')),
  add column career text check (career in ('none', 'hobby', 'elementary', 'middle', 'high')),
  add column career_years integer check (career_years between 0 and 50);
