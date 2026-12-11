// 포지션 배정 "참여 현황" 집계. 쿼터별로 출전(11명 안에 배정)·대기(엔트리에는 있지만 배정 안 됨)·없음을 구분한다.

export type QuarterState = "play" | "bench" | "none";

export interface ParticipationRow {
  id: string;
  name: string;
  states: QuarterState[]; // 쿼터 순서대로
  played: number;
  benched: number;
}

interface PersonLike { id: string; name: string }
interface QuarterLike {
  result: Record<string, PersonLike | null>;
  attending_members?: PersonLike[] | null;
}

/**
 * 출전은 result(배정된 자리)에서, 대기는 attending_members(그 쿼터 엔트리) 중 배정 안 된 사람에서 센다.
 * 엔트리가 저장되지 않은 쿼터(null)는 대기를 알 수 없으므로 출전한 사람만 센다.
 * 정렬: 출전 많은 순 → 같으면 대기 많은 순 → 이름순.
 */
export function quarterParticipation(quarters: QuarterLike[]): ParticipationRow[] {
  const rows = new Map<string, ParticipationRow>();
  const row = (p: PersonLike): ParticipationRow => {
    let r = rows.get(p.id);
    if (!r) {
      r = { id: p.id, name: p.name, states: quarters.map(() => "none" as QuarterState), played: 0, benched: 0 };
      rows.set(p.id, r);
    }
    return r;
  };

  quarters.forEach((q, i) => {
    const starters = new Set<string>();
    for (const m of Object.values(q.result ?? {})) {
      if (!m) continue;
      starters.add(m.id);
      const r = row(m);
      if (r.states[i] !== "play") { r.states[i] = "play"; r.played += 1; }
    }
    for (const m of q.attending_members ?? []) {
      if (!m || starters.has(m.id)) continue;
      const r = row(m);
      if (r.states[i] === "none") { r.states[i] = "bench"; r.benched += 1; }
    }
  });

  return [...rows.values()].sort((a, b) => b.played - a.played || b.benched - a.benched || a.name.localeCompare(b.name, "ko"));
}
