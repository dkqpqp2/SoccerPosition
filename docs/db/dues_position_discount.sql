-- 회비 포지션 우대: 힘든 포지션(야구 포수, 축구 골키퍼 등)의 회비를 깎아 주거나 면제하는 팀 설정
-- Supabase SQL 에디터에서 한 번 실행. 기존 dues_settings 테이블에 컬럼만 추가하므로 RLS 설정은 그대로다(이미 켜져 있어야 함).
alter table dues_settings
  add column if not exists position_discount_positions text[] not null default '{}',
  add column if not exists position_discount_amount integer;

alter table dues_settings
  drop constraint if exists dues_settings_position_discount_amount_check;
alter table dues_settings
  add constraint dues_settings_position_discount_amount_check
  check (position_discount_amount is null or (position_discount_amount >= 0 and position_discount_amount <= 10000000));

-- 확인: 두 컬럼이 보여야 한다
select column_name, data_type from information_schema.columns
where table_name = 'dues_settings' and column_name like 'position_discount%';
