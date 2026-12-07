-- 포지션 배정 후보: 자리마다 후보1·후보2를 저장한다. 선발(result)과 따로 저장해서 쿼터 출전 집계(선발만 셈)에 영향이 없다.
-- 형식: { "자리id": [후보1 팀원 또는 null, 후보2 팀원 또는 null] }
-- Supabase SQL 에디터에서 한 번 실행. 기존 position_assignments 테이블에 컬럼만 추가하므로 RLS 설정은 그대로다(이미 켜져 있어야 함).
alter table position_assignments
  add column if not exists backups jsonb not null default '{}'::jsonb;

-- 확인: backups 컬럼이 보여야 한다
select column_name, data_type from information_schema.columns
where table_name = 'position_assignments' and column_name = 'backups';
