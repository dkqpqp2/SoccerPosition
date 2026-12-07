# 전술판 템플릿·반코트·개인 보기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 감독·코치가 템플릿(코너킥·역습·압박·빌드업)으로 전술판을 시작하고, 반코트에서 단계 설명과 선수별 역할 메모·개인 보기로 선수에게 설명할 수 있게 한다.

**Architecture:** 템플릿은 코드(`src/lib/tacticsTemplates.ts`)에 말·화살표 데이터로 내장하고 기존 편집기·재생을 재사용한다. 반코트는 보드의 `view` 값(`full|half`)으로 구분하고 재생 계산의 세로 비율(`aspect`)을 인자로 일반화한다. 설명 문구(`Arrow.caption`)와 역할 메모(`Token.note`)는 기존 JSON 컬럼에 필드만 추가한다.

**Tech Stack:** Next.js 14 App Router, Supabase(`tactics_boards`), TypeScript, Tailwind. 테스트 러너 없음 → 검증은 임시 `.mts` 스크립트 + `npx tsc --noEmit` + `npm run build`.

**Spec:** `docs/superpowers/specs/2026-12-07-tactics-templates-design.md`

## Global Constraints

- `main`에 직접 커밋 금지. 단계(P1/P2/P3)마다 `main`에서 새 브랜치(`feat/tactics-templates-p1` 등). 배포는 정호가 "배포해줘"라고 할 때만.
- P1 배포 전에 DB 컬럼 SQL을 정호가 실행해야 함(코드보다 먼저). SQL: `alter table tactics_boards add column if not exists view text not null default 'full' check (view in ('full','half'));` (RLS는 이미 켜져 있음, 정책 변경 없음)
- 좌표는 0~100. 제한: `MAX_TOKENS`=40, `MAX_ARROWS`=40(`tacticsBoard.ts`), 역할 메모 ≤60자, 단계 설명 ≤40자, 반코트 화면 비율 `paddingBottom: 80%`, 전체 코트 비율 1.4(기본값, 기존 동작 유지).
- 감독 이름은 템플릿 6·7·8에만 "○○ 스타일"로 표기하고, 템플릿 선택 화면과 보드에 "특징을 단순화한 예시이며 실제 경기와 다를 수 있어요"를 표시.
- 반코트·템플릿 보드에서는 `applyZoneLabel`, `detectFormationName`, 포메이션 선택, 포지션 배정 불러오기, AI 제안을 건너뛰거나 숨김. 템플릿의 `us` 말은 `posManual: true`.
- 권한: 보드 생성·수정은 `canManage`(기존 API 그대로). 팀 격리(`.eq("team_id", teamId)`) 유지. 새 API 없음.
- 소스 파일 다수가 CRLF — 편집 시 줄바꿈 유지(Edit 도구는 한 줄 안 수정이면 안전, 여러 줄 삽입은 python으로 `\r\n` 유지).
- 파일 상단 주석·UI 문구는 한국어.

## Review Focus

- 기존 보드(`view` 컬럼 없음/`full`)는 변화 없이 열려야 함 — API가 `view`를 못 받는 구버전 응답에서도 `full`로 취급.
- POST/PATCH에 `view: "banana"` 같은 값 → 400, `note`가 숫자·객체이면 버림, 길이 초과는 자름.
- 템플릿 보드에서 말을 드래그해도 포지션 이름이 바뀌지 않음(`posManual`), 11명이어도 포메이션 이름이 덮어써지지 않음.
- 좌우 반전을 두 번 하면 원래 좌표로 돌아오고 0~100 밖으로 나가지 않음.
- 라운지 보드 선택 목록에 반코트 보드가 보이지 않음(목록 API가 `view`를 돌려줌).
- 설명이 없는 화살표·메모가 없는 말에서 화면이 비어 보이거나 깨지지 않음.

---

## Phase 1 — 반코트 + 템플릿 선택

### Task 1: 재생 계산의 세로 비율 일반화

**Files:**
- Modify: `src/lib/tacticsBoard.ts` (공용 타입·상수 추가), `src/lib/tacticsPlayback.ts`
- Scratch: `<scratchpad>/playback_aspect.mts`

**Interfaces:**
- Produces: `tacticsBoard.ts`: `export type BoardView = "full" | "half"`, `export const PITCH_ASPECT: Record<BoardView, number> = { full: 1.4, half: 0.8 }`, `export function normalizeView(v: unknown): BoardView` (`"half"`만 half, 나머지 full).
- Produces: `tacticsPlayback.ts`: `buildPlaybackSteps(tokens, arrows, aspect = 1.4)`; `arrowLength`·거리 비교가 `aspect`를 사용. `positionsAt`은 변경 없음(단계에 이미 계산된 시간 사용).

- [ ] **Step 1: 스크립트 작성** — 같은 말·화살표로 `buildPlaybackSteps(t, a)`와 `buildPlaybackSteps(t, a, 1.4)`의 `durationMs`·`moves.length` 배열이 동일, `aspect=0.8`이면 세로로 긴 화살표의 `durationMs`가 더 짧음을 assert.
- [ ] **Step 2: 실행해서 실패 확인** (`aspect` 인자 없음). 실행: `node --import file:///<scratchpad>/register-ts.mjs <scratchpad>/playback_aspect.mts`
- [ ] **Step 3: 구현** — 위 시그니처대로 `1.4` 리터럴 3곳(`arrowLength`, 패스-움직임 거리, 움직임-선수 거리)을 `aspect` 인자로 교체. `arrowLength(a, aspect)`.
- [ ] **Step 4: 실행해서 통과 확인 + `npx tsc --noEmit`** (라운지의 기존 호출이 인자 없이 컴파일되는지 포함).
- [ ] **Step 5: 커밋**

### Task 2: 데이터 필드(`view`, `note`, `caption`)와 API 검증

**Files:**
- Modify: `src/lib/tacticsBoard.ts`, `src/app/api/tactics/route.ts`, `src/app/api/tactics/[id]/route.ts`
- Scratch: `<scratchpad>/board_fields.mts`

**Interfaces:**
- Produces: `Token.note?: string`, `Arrow.caption?: string`; `export const MAX_NOTE = 60; export const MAX_CAPTION = 40;` `export function clampTexts(tokens: unknown[], arrows: unknown[]): { tokens: unknown[]; arrows: unknown[] }` — 각 항목이 객체면 `note`/`caption`이 문자열이면 길이 제한, 아니면 삭제하고 나머지 필드는 그대로 반환.
- `sanitizeBoard`는 `note`/`caption`을 보존(위 길이 제한)하도록 확장.
- Produces: API — POST 본문 `view?: unknown`, PATCH 본문 `view?: unknown`: `"full"|"half"`이 아니고 `undefined`도 아니면 400 `{error:"view 값이 올바르지 않아요"}`. POST는 `view`(기본 `"full"`)를 insert, PATCH는 `view`가 있으면 update. 두 API 모두 `tokens`/`arrows`를 `clampTexts`로 통과. GET 목록(`/api/tactics`)의 select에 `view` 추가.

- [ ] **Step 1: 스크립트 작성** — `clampTexts`: `note` 100자 → 60자, `note: 5` → 키 삭제, 알 수 없는 필드 보존, 비객체 항목은 그대로; `normalizeView("half")==="half"`, `normalizeView(undefined)==="full"`, `normalizeView("x")==="full"`; `sanitizeBoard`가 `note`·`caption`을 유지.
- [ ] **Step 2: 실행해서 실패 확인**
- [ ] **Step 3: 구현** — `tacticsBoard.ts`에 타입·상수·함수, 두 route 수정(검증은 `if (body.view !== undefined && body.view !== "full" && body.view !== "half") return 400`).
- [ ] **Step 4: 통과 + `tsc`**
- [ ] **Step 5: 정호에게 SQL 전달** (위 Global Constraints의 SQL) — 실행 확인 전에는 배포하지 않음.
- [ ] **Step 6: 커밋**

### Task 3: 템플릿 데이터 — 코너킥 5종 + 검증 스크립트

**Files:**
- Create: `src/lib/tacticsTemplates.ts`, `<scratchpad>/templates_check.mts`

**Interfaces:**
- Produces: `export interface TacticsTemplate { id: string; category: "corner-attack" | "corner-defense" | "counter" | "press" | "buildup"; title: string; summary: string; styleNote?: string; view: BoardView; tokens: Token[]; arrows: Arrow[] }`, `export const TEMPLATE_CATEGORIES: { key: TacticsTemplate["category"]; label: string }[]`, `export const TEMPLATES: TacticsTemplate[]`, `export function instantiateTemplate(t: TacticsTemplate): { tokens: Token[]; arrows: Arrow[] }` (말·화살표에 새 id 부여, 같은 템플릿 안의 id 대응은 유지하지 않아도 됨 — 화살표는 id로 말을 참조하지 않음), `export function mirrorBoard<T extends { tokens: Token[]; arrows: Arrow[] }>(b: T): T` (x → 100-x, 좌표·곡선 모두).
- 템플릿 내용: 설계 문서 5.3의 1~5번. 말 `pos`·`note`(역할 메모)·`posManual: true`(us), 화살표 `caption`(단계 설명) 포함. 공은 코너 위치(오른쪽 위, 약 x=97,y=3)에서 시작. 모든 규칙은 `templates_check.mts`에서 검증.

- [ ] **Step 1: `templates_check.mts` 작성** — 모든 `TEMPLATES`에 대해: 말 ≤40, 화살표 ≤40, 말·화살표 id 유일, 좌표 0~100, 공 정확히 1개, 각 `move` 화살표 시작점이 어느 말과 `MOVER_MAX_DIST`(14, 세로×aspect) 이내, 각 `pass`가 공 근처에서 시작하거나 앞 패스의 도착점에서 시작, `buildPlaybackSteps` 단계 ≥2이며 모든 단계에 `caption`(패스 또는 움직임)이 하나 이상, `note`/`caption` 길이 제한, 반코트 템플릿의 `us`는 전부 `posManual: true`, `mirrorBoard` 두 번 적용하면 원본과 같고 0~100 유지. 코너킥 5종이 존재하고 `view === "half"`인지.
- [ ] **Step 2: 실행해서 실패 확인** (템플릿 없음).
- [ ] **Step 3: 구현** — 템플릿 1~5(니어포스트 침투·짧은 코너·파포스트 / 지역방어·맨마킹+지역 혼합)와 도우미 함수. 내용은 조사 출처(FIFA Training Centre)에 맞춰 단순화.
- [ ] **Step 4: 통과 확인 + `tsc`**; 실패하는 템플릿은 도착 지점을 조정(재생 로직은 바꾸지 않음).
- [ ] **Step 5: 커밋**

### Task 4: 템플릿 데이터 — 역습·압박·빌드업 3종

**Files:** Modify `src/lib/tacticsTemplates.ts`; (검증은 Task 3의 스크립트에 6~8번 존재·`view === "full"` 검사 추가)

**Interfaces:** Consumes: Task 3의 `TacticsTemplate`. Produces: `TEMPLATES`에 id가 `counter-fast`(모리뉴·시메오네 스타일), `press-gegen`(클롭 스타일), `buildup-325`(과르디올라 스타일)인 항목 추가. 세 항목은 `styleNote`에 "특징을 단순화한 예시이며 실제 경기와 다를 수 있어요" 포함. 우리 팀 11명(`GK` 1 + 필드 10), 전체 코트(우리 팀이 아래→위 공격), 상대 11명.

- [ ] **Step 1: 검사 확장** — 전체 코트 템플릿: 우리 `GK` 1명 포함 11명, 상대 11명, `styleNote` 존재.
- [ ] **Step 2: 실행해서 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 + `tsc`**
- [ ] **Step 5: 커밋**

### Task 5: 반코트 편집 화면

**Files:**
- Modify: `src/app/tactics/[id]/page.tsx`

**Interfaces:**
- Consumes: `BoardView`, `PITCH_ASPECT`, `normalizeView`(Task 1·2), `mirrorBoard`(Task 3), `buildPlaybackSteps(tokens, arrows, aspect)`.
- 동작: 보드 로드 시 `view = normalizeView(data.view)` 상태 저장. `view === "half"`이면 — 코트 박스 `paddingBottom: 80%`와 반코트 선(설계 5.2의 수치: 페널티 박스 폭 59%·깊이 31%, 골 에어리어 폭 27%·깊이 10.5%, 페널티 스팟 y≈21%, 페널티 아크, 위쪽 두 코너 아크, 위쪽 골대) 표시; 재생·드래그 판정은 `PITCH_ASPECT[view]` 사용; `applyZoneLabel` 호출 안 함; `detectFormationName` 대신 저장할 `formation_name`은 불러온 값 그대로; 포메이션 선택, "포지션 배정에서 불러오기", "커스텀 포메이션으로 저장", AI 제안 섹션 숨김; "좌우 반전" 버튼 추가(`mirrorBoard`로 `tokens`·`arrows` 갱신 + dirty). 저장(PATCH) 본문에 `view` 포함. `full`이면 지금과 동일.

- [ ] **Step 1:** `view` 상태·로드·저장(PATCH에 `view`) 추가, `aspect` 상수 도출.
- [ ] **Step 2:** 코트 박스 비율·선 렌더를 `view` 분기로(반코트 선은 별도 작은 렌더 함수).
- [ ] **Step 3:** 재생(`buildPlaybackSteps(..., aspect)`)과 드래그 판정의 `1.4`를 `aspect`로 교체, `applyZoneLabel`·`detectedFormation` 가드.
- [ ] **Step 4:** 섹션 숨김 + 좌우 반전 버튼.
- [ ] **Step 5: 검증** — `npx tsc --noEmit`, `npm run build`. 가능하면 `preview_start`로 `/tactics/[id]`를 열어 확인(로그인이 필요해 불가하면 정호에게 폰 확인 요청, 못 봤다고 보고).
- [ ] **Step 6: 커밋**

### Task 6: 템플릿 선택 화면 + 라운지 제외

**Files:**
- Modify: `src/app/tactics/page.tsx`, `src/components/lounge/TacticsSessionPanel.tsx`

**Interfaces:**
- Consumes: `TEMPLATES`, `TEMPLATE_CATEGORIES`, `instantiateTemplate`(Task 3·4), `/api/tactics` POST(`view`, `tokens`, `arrows`, `formation_name`), 목록 응답의 `view`.
- 동작(`/tactics`): "새 전술판 만들기" 모달에 선택 추가 — "빈 전술판"(기존 흐름) / "템플릿으로 시작". 템플릿 선택 시 분류 탭 → 카드(이름·요약·`styleNote`) → 고르면 제목(기본값 템플릿 이름, 수정 가능) 확인 → POST(`formation_name = template.title`, `view = template.view`, `instantiateTemplate` 결과) → `/tactics/[id]`로 이동. 모달에 "특징을 단순화한 예시이며 실제 경기와 다를 수 있어요" 표시.
- 동작(라운지 `BoardPicker`): `/api/tactics` 목록에서 `view === "half"`인 보드를 제외하고 하나라도 제외했으면 "반코트 전술판은 아직 라운지에서 쓸 수 없어요" 안내 한 줄.

- [ ] **Step 1:** `/tactics` 모달 2단계 UI(`step: "choose" | "template" | "blank"` 상태) 구현. 기존 빈 전술판 생성 코드는 그대로 유지.
- [ ] **Step 2:** 템플릿 카드 목록·생성(POST)·이동.
- [ ] **Step 3:** 라운지 목록 필터 + 안내 문구.
- [ ] **Step 4: 검증** — `tsc`, `npm run build`; 템플릿 생성 → 열기 → 재생 흐름은 가능하면 `preview_start`로, 불가하면 못 했다고 보고.
- [ ] **Step 5: 커밋 후 정호에게 보고** (SQL 실행 여부 확인 → 배포 요청 대기)

---

## Phase 2 — 단계 설명

### Task 7: 재생 중 단계 설명 띠 + 설명 편집

**Files:**
- Modify: `src/lib/tacticsPlayback.ts`, `src/app/tactics/[id]/page.tsx`
- Scratch: `<scratchpad>/step_caption.mts`

**Interfaces:**
- Produces: `tacticsPlayback.ts`: `export function stepIndexAt(steps: PlaybackStep[], elapsedMs: number): number` (재생 시간에 해당하는 단계 index, 끝났으면 마지막 index), `export function stepCaption(step: PlaybackStep): string` (패스 화살표 `caption` → 없으면 움직임 화살표 중 `caption` 있는 첫 번째 → 없으면 `""`).
- 동작: 재생 중 코트 아래에 "① 설명" 띠(단계 번호 + 설명, 없으면 띠 숨김). 편집 모드에서 화살표 번호 라벨을 누르면 입력칸(40자) 열림 → `arrow.caption` 갱신 + dirty.

- [ ] **Step 1: 스크립트** — 3단계 보드에서 `stepIndexAt`이 경계 시각(0, 첫 단계 끝 직전/직후, 총 시간 이후)에서 0/0/1/마지막을 돌려줌, `stepCaption`이 패스 우선·움직임 대체·없으면 빈 문자열.
- [ ] **Step 2: 실패 확인 → Step 3: 구현(함수 + UI) → Step 4: 통과 + `tsc` + `npm run build`**
- [ ] **Step 5: 커밋**

---

## Phase 3 — 역할 메모와 개인 보기

### Task 8: 역할 메모 편집과 개인 보기

**Files:**
- Modify: `src/app/tactics/[id]/page.tsx`
- Scratch: `<scratchpad>/focus_arrows.mts` (순수 함수가 있으면)

**Interfaces:**
- Consumes: `Token.note`, `MAX_NOTE`, `buildPlaybackSteps`(각 단계의 `moves[].tokenId`).
- Produces: `tacticsPlayback.ts`: `export function arrowsOfToken(steps: PlaybackStep[], tokenId: string): Arrow[]` (그 선수가 따라가는 움직임 화살표 객체 목록. 화면에서는 `arrow.id`로 강조 여부를 판단).
- 동작: 편집자가 `us` 말을 선택하면 선택 패널에 역할 메모 입력칸(60자, `note` 갱신+dirty)과 "이 선수 시점으로 보기" 버튼. 보기 전용 팀원은 말을 누르면 개인 보기. 개인 보기 상태(`focusTokenId`)에서 선택 선수 외 말은 투명도 25%, 그 선수의 움직임 화살표(`arrowsOfToken`)만 진하게·나머지 화살표는 흐리게, 코트 아래에 선수 이름·포지션과 메모 카드(없으면 "아직 역할 메모가 없어요"). 같은 말 다시 누르기·코트 빈 곳 누르기로 해제. 편집 모드의 그리기·이동 동작과 충돌하지 않도록 개인 보기 중에는 그리기 시작을 막는다.

- [ ] **Step 1: 스크립트** — 2명이 움직이는 보드에서 `arrowsOfToken`이 각자 자기 화살표만 돌려주고, 움직임이 없는 선수는 빈 배열.
- [ ] **Step 2: 실패 확인 → Step 3: `arrowsOfToken` 구현 → Step 4: 통과**
- [ ] **Step 5:** 메모 입력·선택 패널 버튼, 개인 보기 상태·강조 렌더, 보기 전용 탭 진입, 해제 동작.
- [ ] **Step 6: 검증** — `tsc`, `npm run build`; 보기 전용(일반 팀원) 계정에서 말을 눌러 개인 보기가 되는지는 폰 확인을 정호에게 요청(로그인 필요하면 못 했다고 보고).
- [ ] **Step 7: 커밋**

---

## Self-Review 결과

- **스펙 커버리지:** 반코트(T1·T5), 템플릿 8종·선택 화면(T3·T4·T6), 좌우 반전(T3 함수·T5 버튼), 라운지 제외(T6), AI·불러오기 숨김(T5), 설명 띠(T7), 메모·개인 보기(T8), DB 컬럼(T2 SQL), 표기 문구(T4·T6). 팀 선수 이름 자동 채우기는 스펙에서 "선택(시간 부족 시 제외)"이므로 이번 계획에서 제외하고 후속으로 둠.
- **타입 일관성:** `BoardView`·`PITCH_ASPECT`·`normalizeView`(T1) → T5·T6, `clampTexts`·`MAX_NOTE`·`MAX_CAPTION`(T2) → T7·T8, `instantiateTemplate`·`mirrorBoard`(T3) → T5·T6, `arrowsOfToken`은 T8에서 정의·사용.
- **비율:** 구현 단위 8개, 코드 본문은 시그니처와 검증 기준 위주.
