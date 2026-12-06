-- 시작 팀: 앱을 새로 켤 때마다 먼저 보여줄 팀. 비어 있으면(null) 마지막으로 보던 팀(active_team_id)으로 연다.
-- Supabase SQL 에디터에서 한 번 실행. 기존 users 테이블에 컬럼만 추가하므로 RLS 설정은 그대로다(이미 켜져 있어야 함).
-- 팀이 지워지면 시작 팀 설정은 자동으로 풀린다(on delete set null).
alter table users
  add column if not exists default_team_id uuid references teams(id) on delete set null;

-- 확인: default_team_id 컬럼이 보여야 한다
select column_name, data_type from information_schema.columns
where table_name = 'users' and column_name = 'default_team_id';
