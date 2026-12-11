// 포지션 배정 "참여 현황" 집계. 쿼터별로 출전(11명 안에 배정)·골키퍼·대기(엔트리에는 있지만 배정 안 됨)·없음을 구분한다.

export type QuarterState = "play" | "gk" | "bench" | "none";

export interface ParticipationRow {
  id: string;
  name: string;
  states: QuarterState[]; // 쿼터 순서대로
  played: number; // 골키퍼로 뛴 쿼터도 출전에 포함
  gk: number;
  benched: number;
}

interface PersonLike { id: string; name: string }
interface SlotLike { id: string; label?: string }
interface QuarterLike {
  result: Record<string, PersonLike | null>;
  formation_slots?: SlotLike[] | null;
  attending_members?: PersonLike[] | null;
}

/** 이 쿼터에서 골키퍼 자리(id 또는 라벨이 GK)에 배정된 사람들의 id */
export function goalkeeperIds(q: Pick<QuarterLike, "result" | "formation_slots">): Set<string> {
  const ids = new Set<string>();
  const gkSlots = new Set<string>(["GK"]);
  for (const s of q.formation_slots ?? []) {
    if (s && (s.id === "GK" || s.label === "GK")) gkSlots.add(s.id);
  }
  for (const slotId of gkSlots) {
    const m = q.result?.[slotId];
    if (m) ids.add(m.id);
  }
  return ids;
}

/**
 * 출전은 result(배정된 자리)에서, 대기는 attending_members(그 쿼터 엔트리) 중 배정 안 된 사람에서 센다.
 * 골키퍼 자리에 선 쿼터는 "gk"로 따로 표시하고 출전 수에도 포함한다.
 * 엔트리가 저장되지 않은 쿼터(null)는 대기를 알 수 없으므로 출전한 사람만 센다.
 * 정렬: 출전 많은 순 → 같으면 대기 많은 순 → 이름순.
 */
export function quarterParticipation(quarters: QuarterLike[]): ParticipationRow[] {
  const rows = new Map<string, ParticipationRow>();
  const row = (p: PersonLike): ParticipationRow => {
    let r = rows.get(p.id);
    if (!r) {
      r = { id: p.id, name: p.name, states: quarters.map(() => "none" as QuarterState), played: 0, gk: 0, benched: 0 };
      rows.set(p.id, r);
    }
    return r;
  };

  quarters.forEach((q, i) => {
    const keepers = goalkeeperIds(q);
    const starters = new Set<string>();
    for (const m of Object.values(q.result ?? {})) {
      if (!m) continue;
      starters.add(m.id);
      const r = row(m);
      const next: QuarterState = keepers.has(m.id) ? "gk" : "play";
      if (r.states[i] === "none") {
        r.states[i] = next;
        r.played += 1;
        if (next === "gk") r.gk += 1;
      } else if (r.states[i] === "play" && next === "gk") {
        r.states[i] = "gk"; // 같은 쿼터에 두 자리에 있으면 골키퍼를 우선
        r.gk += 1;
      }
    }
    for (const m of q.attending_members ?? []) {
      if (!m || starters.has(m.id)) continue;
      const r = row(m);
      if (r.states[i] === "none") { r.states[i] = "bench"; r.benched += 1; }
    }
  });

  return [...rows.values()].sort((a, b) => b.played - a.played || b.benched - a.benched || a.name.localeCompare(b.name, "ko"));
}

/** 수동 입력 쿼터 수 정리: 0 이상의 정수만, 터무니없이 큰 값은 막는다 */
export function cleanExtraQuarters(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 999) : 0;
}
