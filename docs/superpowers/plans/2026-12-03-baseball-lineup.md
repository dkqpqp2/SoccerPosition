# 야구 라인업 + 팀 종목 선택 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 새 팀의 팀장이 종목(축구·풋살 / 야구)을 고르고, 야구 팀이 타순·수비 포지션 라인업을 짜서 팀원에게 알리고 공유한다.

**Architecture:** `teams.sport`(null=미선택)를 추가하고 종목별 포지션 목록·메뉴 분기를 코드로 처리한다. 야구 라인업은 새 테이블 `baseball_lineups`와 새 API·화면으로 따로 만들어 축구 코드를 건드리지 않는다.

**Tech Stack:** Next.js App Router, Supabase(`supabaseAdmin`), Tailwind. 검증은 `npx tsc --noEmit`, `npm run build`, 스크래치패드의 `npx tsx` 시나리오 스크립트, chrome-devtools 화면 확인(가짜 fetch).

**Spec:** `docs/superpowers/specs/2026-12-03-baseball-lineup-design.md`

## Global Constraints
- 종목 값은 `'soccer'` | `'baseball'`, `null`은 "아직 안 고름". 기존 팀은 SQL로 `'soccer'`.
- 안티골: 기존 축구·풋살 팀의 화면과 동작이 달라지면 실패.
- 모든 쿼리에 `.eq("team_id", teamId)`, 요청 바디의 `member_id`는 같은 팀 소속인지 따로 검증, 팀원 조회에 `.is("left_at", null)`, 존재 확인은 `.limit(1)`.
- 새 테이블은 `enable row level security`(정책 없음). DDL은 사용자가 실행하고, 실행 전에는 배포하지 않는다.
- 공개 공유 라우트는 `select("*")` 금지.
- 브랜치에서만 작업, 커밋·배포는 사용자가 말할 때만. 배포 전 `npx tsc --noEmit` + `npm run build`.
- 알림 문구는 ⚾, 한국어.

## Review Focus
- 기존 팀(`sport = 'soccer'`)에는 종목 선택 화면이 절대 안 뜬다.
- `sport`가 null이거나 알 수 없는 값이어도 화면이 깨지지 않는다(축구와 같게 동작).
- 라인업에 다른 팀의 `member_id`를 섞어 보내면 거절된다.
- 같은 선수 두 번, 같은 수비 포지션 두 번, 야구 목록에 없는 포지션은 400.
- 지명타자를 쓸 때와 안 쓸 때 투수 처리가 다르다(쓰면 투수는 타순 밖).
- 팀장이 아닌 사람은 종목을 못 바꾼다.
- 앱 안에서는(특히 아이폰 앱) Google Play 등 다른 스토어 문구·버튼이 절대 안 보인다.
- 웹에서 야구를 골라도 저장되지 않고(시작 버튼 막힘), 설치 안내가 나온다.

## File Structure
- `docs/db/baseball.sql` (신규): `teams.sport`, `baseball_lineups`, RLS.
- `src/lib/sports.ts` (신규): 종목 타입·선택지·메뉴 숨김 규칙.
- `src/lib/positions.ts` (수정): 야구 포지션과 종목별 getter.
- `src/lib/lineup.ts` (신규): 라인업 입력 검증(순수 함수).
- `src/app/api/team/route.ts` (수정), `src/app/api/team/sport/route.ts` (신규).
- `src/components/SportPicker.tsx` (신규), `src/app/dashboard/page.tsx` (수정).
- `src/components/AppLayout.tsx` (수정): 메뉴 분기.
- `src/components/PositionSelect.tsx` 외 포지션 표시 화면 (수정).
- `src/app/api/lineups/**` (신규), `src/app/lineup/**` (신규), `src/app/share/lineup/[id]/page.tsx` (신규).

---

### Task 1: DB 변경 SQL
**Files:** Create `docs/db/baseball.sql`
**Interfaces — Produces:** `teams.sport text null check in ('soccer','baseball')`; 테이블 `baseball_lineups(id uuid pk, team_id uuid fk, match_id uuid null, name text, use_dh boolean, batting_order jsonb, pitcher_member_id uuid null, bench jsonb, created_by uuid, created_at, updated_at)`.
- [ ] **Step 1:** 위 스키마로 SQL 작성. `update teams set sport = 'soccer' where sport is null`를 **컬럼 추가 직후 한 번** 넣고(기존 팀 채움), 새 테이블에 `alter table ... enable row level security`. `(team_id, match_id, name)` 중복 방지 유니크 인덱스(match_id가 null이면 `coalesce` 사용).
- [ ] **Step 2:** 사용자에게 SQL을 주고 실행 확인을 기다린다. 실행 후 `node .claude/skills/db-migration/scripts/rls-scan.mjs`가 EXPOSED 0개, 기존 팀 전부 `sport = 'soccer'`(읽기 전용 스크립트로 확인).

### Task 2: 종목·포지션 라이브러리
**Files:** Create `src/lib/sports.ts`; Modify `src/lib/positions.ts`
**Interfaces — Produces:**
- `type Sport = "soccer" | "baseball"`; `normalizeSport(v: unknown): Sport | null`(알 수 없는 값은 null); `effectiveSport(v: unknown): Sport`(null/알 수 없는 값 → `"soccer"`); `SPORT_OPTIONS: {value: Sport|"basketball"; label: string; available: boolean}[]`(농구는 `available:false`); `SOCCER_ONLY_PATHS: string[]`(`/formations`,`/assign`,`/tactics`,`/tactics/shared`,`/scrimmage`,`/stats`).
- `positionsFor(sport: Sport): Position[]`, `positionMapFor(sport)`, `positionGroupsFor(sport)`; 야구 목록은 P(투수) C(포수) 1B 2B 3B SS(유격수) LF CF RF DH(지명타자).
- [ ] **Step 1: 실패하는 시나리오 스크립트** `positions_sport_check.ts`: `normalizeSport("baseball")==="baseball"`, `normalizeSport("zzz")===null`, `effectiveSport(null)==="soccer"`, `positionsFor("soccer")`가 기존 `POSITIONS`와 같은 객체, `positionsFor("baseball")`에 `DH`와 `SS`가 있고 `GK`는 없음, 농구는 `available:false`.
- [ ] **Step 2:** 실행해 FAIL 확인. **Step 3:** 구현(기존 `POSITIONS` 등 export는 그대로 둔다). **Step 4:** PASS 확인 + `npx tsc --noEmit`.

### Task 3: 팀 종목 API와 선택 화면
**Files:** Modify `src/app/api/team/route.ts`; Create `src/app/api/team/sport/route.ts`, `src/components/SportPicker.tsx`; Modify `src/app/dashboard/page.tsx`
**Interfaces:** Consumes Task 2의 `normalizeSport`, `SPORT_OPTIONS`. Produces `GET /api/team`의 `sport: "soccer"|"baseball"|null`; `PUT /api/team/sport {sport}` → `{sport}`.
- [ ] **Step 1:** `GET /api/team`의 teams select에 `sport` 추가, 응답에 포함.
- [ ] **Step 2:** `PUT /api/team/sport`: 팀장(`isOwner`)만, 값은 `soccer|baseball`만(그 외 400), 자기 팀 `teams` 행만 update. 팀장이 아니면 403.
- [ ] **Step 3:** `SportPicker`: 전체 화면, 축구·풋살 / 야구 / 농구(준비 중, 비활성) 카드, 고르면 PUT 후 콜백. 대시보드에서 `team.is_owner && team.sport === null`일 때만 다른 화면 대신 표시.
- [ ] **Step 4:** 팀장 전용 "종목 변경" 항목을 대시보드 팀 설정 영역에 추가.
- [ ] **Step 5:** 가짜 fetch로 화면 확인: `sport:'soccer'` 팀장 → 선택 화면 안 뜸, `sport:null` 팀장 → 뜸, `sport:null` 일반 팀원 → 안 뜸.

### Task 3b: 앱 전용 정책의 공통 부품
**Files:** Create `src/lib/storeLinks.ts`, `src/lib/useNativeApp.ts`, `src/components/InstallPrompt.tsx`; Modify `src/components/SportPicker.tsx`
**Interfaces — Produces:** `PLAY_STORE_URL`, `APP_STORE_URL`; `useNativeApp(): { ready: boolean; platform: "ios" | "android" | "web"; native: boolean }`(첫 렌더 전에는 `ready:false`); `<InstallPrompt message?: string />`(앱 안에서는 아무것도 안 그린다; 아이폰 브라우저면 App Store, 안드로이드 브라우저면 Play, 그 외(데스크톱)는 둘 다).
- [ ] **Step 1:** 위 세 파일 작성. 아이폰 브라우저 판별은 `navigator.userAgent`의 `iPhone|iPad|iPod`.
- [ ] **Step 2:** `SportPicker`에서 야구를 골랐고 `ready && !native`이면 시작 버튼을 막고 `<InstallPrompt message="야구는 앱에서만 쓸 수 있어요" />`를 보여 준다. 축구는 어디서나 선택 가능.
- [ ] **Step 3:** 가짜 환경(`Capacitor.getPlatform` 값을 바꿔)으로 화면 확인: 웹+데스크톱(버튼 2개), 웹+아이폰 UA(App Store만), 웹+안드로이드 UA(Play만), 앱(ios/android)에서는 야구 선택 가능하고 설치 안내가 없음.

### Task 4: 메뉴 분기
**Files:** Modify `src/components/AppLayout.tsx`, `src/app/members/page.tsx`(코칭 탭)
**Interfaces:** Consumes `effectiveSport`, `SOCCER_ONLY_PATHS`. Produces 야구 팀 메뉴: 라인업(`/lineup`, `managerOnly`) 표시, `SOCCER_ONLY_PATHS` 숨김, 코칭 탭 숨김.
- [ ] **Step 1:** `AppLayout`의 팀 정보 캐시(`sidebarCache`)에 `sport`를 담고 메뉴 필터에 반영. null/축구는 지금과 완전히 같게.
- [ ] **Step 2:** 화면 확인(가짜 fetch): 축구 팀은 메뉴가 기존과 동일, 야구 팀은 축구 전용 메뉴가 사라지고 라인업이 보인다.

### Task 5: 팀원 포지션 선택 화면을 종목별로
**Files:** Modify `src/components/PositionSelect.tsx` 및 `POSITION_MAP`을 쓰는 `members/[id]/page.tsx`, `members/page.tsx`, `mypage/page.tsx`, `lounge/InfoModals.tsx`, `members/CoachingTab.tsx`(야구 팀에선 안 보임), `api/ai/evaluation/route.ts`
**Interfaces:** Consumes `positionsFor`, `positionMapFor`, `positionGroupsFor`. `PositionSelect`는 `sport?: Sport` prop(기본 축구).
- [ ] **Step 1:** `PositionSelect`가 `sport`에 맞는 목록·그룹을 보여준다(야구 그룹: 투수·포수 / 내야 / 외야 / 지명타자).
- [ ] **Step 2:** 표시 화면의 `POSITION_MAP[...]`을 팀 종목의 맵으로 교체(축구 팀 결과는 동일).
- [ ] **Step 3:** `/api/ai/evaluation`은 팀 종목 목록으로 코드를 검증한다. 시나리오: 야구 팀 요청에서 `GK`는 걸러지고 `SS`는 통과, 축구 팀은 기존과 동일.

### Task 6: 라인업 검증 라이브러리와 API
**Files:** Create `src/lib/lineup.ts`, `src/app/api/lineups/route.ts`, `src/app/api/lineups/[id]/route.ts`
**Interfaces — Produces:** `validateLineup(input: unknown, teamMemberIds: Set<string>): {ok:true; value: LineupValue} | {ok:false; error:string}`, `LineupValue = {name:string; use_dh:boolean; batting_order:{member_id:string; position:string}[]; pitcher_member_id:string|null; bench:string[]}`. API: `GET/POST /api/lineups`, `GET/PUT/DELETE /api/lineups/[id]`(쓰기는 `canManage`, 읽기는 팀원).
- [ ] **Step 1: 실패하는 시나리오 스크립트** `lineup_check.ts`: 정상 9명(DH 없음, 투수 P 포함) 통과 / DH 사용 시 `pitcher_member_id` 필수이고 타순에 `P` 없음 / 같은 선수 두 번 → 오류 / 수비 포지션 중복(`DH` 제외) → 오류 / `GK` 같은 목록 밖 포지션 → 오류 / 다른 팀 `member_id` → 오류 / 10명 → 오류 / 후보와 타순에 같은 선수 → 오류 / 이름 빈 값 → 오류.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS. 
- [ ] **Step 3:** 라우트: `teamMemberIds`는 해당 팀의 활동 중 팀원(`left_at is null`, 용병 포함)에서 읽는다. 같은 `match_id`(또는 독립 세션) 안 이름 중복은 409. 목록 응답은 필요한 컬럼만.

### Task 7: 라인업 화면
**Files:** Create `src/app/lineup/page.tsx`(+ 필요한 컴포넌트)
- [ ] **Step 0:** 앱이 아니면(`ready && !native`) 편집 화면 대신 `<InstallPrompt message="라인업은 앱에서 만들 수 있어요" />`만 보여 준다(목록 보기는 허용).
- [ ] **Step 1:** 목록 + 새로 만들기. 편집: 타순 1~9줄(선수·포지션 고르기), 지명타자 토글, 후보, 다이아몬드 미리보기. 저장 시 검증 오류 문구를 그대로 보여준다.
- [ ] **Step 2:** 가짜 fetch로 화면 확인: 완성 → 저장 호출 본문 확인, 중복 선수 선택 시 막힘.

### Task 8: 알림과 공유
**Files:** Create `src/app/api/lineups/[id]/notify/route.ts`, `src/app/api/share/lineup/[id]/route.ts`, `src/app/share/lineup/[id]/page.tsx`
- [ ] **Step 1:** notify: `canManage`, 라인업에 든 팀원 중 `user_id` 있는 사람에게만(같은 팀 소속 재확인), 제목 "라인업 알림 ⚾".
- [ ] **Step 1b:** 공유 페이지 하단에 `<InstallPrompt message="앱에서 더 편하게 볼 수 있어요" />`(앱 안에서는 안 보임).
- [ ] **Step 2:** 공유 API는 화면이 쓰는 컬럼만 select(이름, 타순, 포지션, 선수 이름)하고 `select("*")`를 쓰지 않는다. 다른 팀 선수 이름이 나오지 않는지 시나리오로 확인.
