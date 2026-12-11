// 포지션 배정 → 전술판으로 가져올 때 쓰는 순수 함수들 (서버·클라이언트 공용, DB 접근 없음)

export interface ImportSlot {
  id: string;
  x: number;
  y: number;
  label: string;
}

export interface ImportableAssignment {
  formation_name: string;
  formation_id?: string | null;
  formation_slots?: ImportSlot[] | null;
  result?: Record<string, { name: string } | null> | null;
}

export interface BoardUsToken {
  id: string;
  x: number;
  y: number;
  team: "us";
  label: string;
  pos: string;
}

/** 배정의 자리들을 전술판의 "우리 팀" 말로 바꾼다. 선수가 배정된 자리는 이름, 비어 있으면 포지션 코드를 라벨로 쓴다. */
export function assignmentToTokens(a: ImportableAssignment): BoardUsToken[] {
  return (a.formation_slots ?? []).map(s => ({
    id: s.id,
    x: s.x,
    y: s.y,
    team: "us" as const,
    label: a.result?.[s.id]?.name ?? s.label,
    pos: s.label,
  }));
}

/** 전술판에 저장할 포메이션 이름: 기본 포메이션이면 그 이름, 팀 커스텀 포메이션이면 그 id, 둘 다 아니면 배정에 적힌 이름 */
export function boardFormationName(a: Pick<ImportableAssignment, "formation_name" | "formation_id">, isKnownFormation: (name: string) => boolean): string {
  if (isKnownFormation(a.formation_name)) return a.formation_name;
  return a.formation_id || a.formation_name;
}

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD). 서버가 UTC라 그냥 toISOString을 쓰면 한국 새벽에 하루 전으로 나온다. */
export function kstToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export const MAX_IMPORT_LIST = 100;

interface SortableAssignment {
  created_at: string;
  matches?: { match_date: string } | null;
}

/**
 * 불러오기 목록 정렬: 오늘·앞으로 있을 경기(가까운 순) → 그 외(최근 순).
 * 지난 경기도 숨기지 않는다 — 경기 뒤에 그 경기의 배정으로 전술판을 만들 수 있어야 해서.
 * 경기와 연결 안 된 독립 세션은 만든 날짜를 기준으로 "그 외"에 넣는다.
 */
export function sortAssignmentsForImport<T extends SortableAssignment>(items: T[], today: string): T[] {
  const dateOf = (x: T) => x.matches?.match_date ?? x.created_at.slice(0, 10);
  const upcoming = items.filter(x => x.matches && x.matches.match_date >= today).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const rest = items.filter(x => !(x.matches && x.matches.match_date >= today)).sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  return [...upcoming, ...rest].slice(0, MAX_IMPORT_LIST);
}

export interface GroupableAssignment {
  id: string;
  session_name: string;
  match_id?: string | null;
  matches?: { title: string | null; match_date: string } | null;
}

export interface AssignmentGroup<T> {
  key: string; // 경기 id, 경기와 연결 안 된 독립 세션은 "none"
  label: string; // 드롭다운에 보이는 이름: "날짜 · 경기 제목"
  items: T[]; // 그 경기의 배정들 (1쿼터, 2쿼터… 숫자 순)
}

/** 목록을 경기(날짜)별로 묶는다. 묶음 순서는 처음 나온 순서를 따르고(목록이 이미 날짜순으로 정렬돼 있음), 묶음 안은 쿼터 번호 순 */
export function groupAssignmentsByMatch<T extends GroupableAssignment>(items: T[]): AssignmentGroup<T>[] {
  const groups: AssignmentGroup<T>[] = [];
  for (const item of items) {
    const key = item.match_id ?? "none";
    let g = groups.find(x => x.key === key);
    if (!g) {
      const m = item.matches;
      const label = item.match_id && m ? `${m.match_date} · ${m.title ?? "경기"}` : "독립 세션";
      g = { key, label, items: [] };
      groups.push(g);
    }
    g.items.push(item);
  }
  for (const g of groups) g.items.sort((a, b) => a.session_name.localeCompare(b.session_name, "ko", { numeric: true }));
  return groups;
}
