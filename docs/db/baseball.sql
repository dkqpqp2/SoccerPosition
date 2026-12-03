-- 팀 종목(teams.sport) + 야구 라인업(baseball_lineups)
-- teams.sport: 'soccer'(축구·풋살) | 'baseball'. null = 아직 종목을 고르지 않은 새 팀(팀장이 처음 들어오면 선택 화면이 뜬다).
-- 이 칸은 이미 있고 NOT NULL + 기본값 'soccer'였다 → 기본값·NOT NULL을 풀어서 새 팀이 null로 시작하게 한다.
-- 기존 팀은 전부 'soccer'인 채로 그대로 → 기존 팀에는 선택 화면이 뜨지 않는다.
-- 앱은 서버(supabaseAdmin)로만 접근하므로 새 테이블은 RLS만 켜고 정책은 만들지 않는다(공개 키로는 읽기·쓰기 모두 막힘).

-- 1) 팀 종목
alter table teams add column if not exists sport text;
alter table teams alter column sport drop not null;
alter table teams alter column sport drop default;

-- sport 칸에 이전에 걸려 있던 제한(이름을 몰라도 sport가 들어간 check만)을 지우고 새로 건다
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'teams'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%sport%'
  loop
    execute format('alter table teams drop constraint %I', c.conname);
  end loop;
end $$;

alter table teams add constraint teams_sport_check check (sport is null or sport in ('soccer', 'baseball'));

-- 2) 야구 라인업
create table if not exists baseball_lineups (
  id                  uuid primary key default gen_random_uuid(),
  team_id             uuid not null references teams(id) on delete cascade,
  match_id            uuid references matches(id) on delete set null,   -- 경기에 연결(없으면 독립 세션)
  name                text not null,
  use_dh              boolean not null default false,                   -- 지명타자 사용 여부(쓰면 투수는 타순 밖)
  batting_order       jsonb not null default '[]'::jsonb,               -- [{ member_id, position }] 최대 9칸, 순서가 타순
  pitcher_member_id   uuid references team_members(id) on delete set null,   -- 지명타자를 쓸 때만 사용
  bench               jsonb not null default '[]'::jsonb,               -- 후보 선수 member_id 목록
  created_by          uuid references users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- 같은 경기(또는 같은 팀의 독립 세션) 안에서 이름 중복 방지
create unique index if not exists baseball_lineups_name_unique
  on baseball_lineups (team_id, coalesce(match_id, '00000000-0000-0000-0000-000000000000'::uuid), name);

create index if not exists baseball_lineups_team_created_idx on baseball_lineups (team_id, created_at desc);

alter table baseball_lineups enable row level security;   -- 정책은 만들지 않는다(서버 전용)
