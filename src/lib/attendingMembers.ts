/** 쿼터 참가 인원(attending_members) 한 명의 저장 형태. 내부 식별자(user_id)는 넣지 않는다. */
export interface StoredAttendingMember {
  id: string;
  name: string;
  position_1st: string | null;
  position_2nd: string | null;
  jersey_number?: number | null;
  is_mercenary?: boolean;
  is_cafe_mercenary?: boolean;
  referrer?: string | null;
}

export interface TeamMemberRow {
  id: string;
  name: string;
  position_1st?: string | null;
  position_2nd?: string | null;
  jersey_number?: number | null;
  is_mercenary?: boolean | null;
  is_cafe_mercenary?: boolean | null;
  referrer?: string | null;
  user_id?: string | null;
}

/**
 * 클라이언트가 보낸 참가 인원 목록을 이 팀 소속 선수만 남기고, 값은 DB 행에서 다시 채운다.
 * 팀 밖 id는 버린다. 입력이 null/배열이 아니면 null(엔트리 없음).
 */
export function pickTeamAttendingMembers(input: unknown, teamMembers: TeamMemberRow[]): StoredAttendingMember[] | null {
  if (!Array.isArray(input)) return null;
  const byId = new Map(teamMembers.map(m => [m.id, m]));
  const seen = new Set<string>();
  const out: StoredAttendingMember[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const id = (raw as { id?: unknown }).id;
    if (typeof id !== "string" || seen.has(id)) continue;
    const m = byId.get(id);
    if (!m) continue;
    seen.add(id);
    out.push({
      id: m.id,
      name: m.name,
      position_1st: m.position_1st ?? null,
      position_2nd: m.position_2nd ?? null,
      jersey_number: m.jersey_number ?? null,
      is_mercenary: !!m.is_mercenary,
      is_cafe_mercenary: !!m.is_cafe_mercenary,
      referrer: m.referrer ?? null,
    });
  }
  return out;
}

type Row = { attending_members?: unknown; result?: unknown } & Record<string, unknown>;

function withoutUserId(v: unknown): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const { user_id: _drop, ...rest } = v as Record<string, unknown>;
  return rest;
}

/** 공개 공유 응답용: 배정 결과·참가 인원에서 내부 user_id를 뺀다(옛 저장분에도 남아 있을 수 있어 읽을 때 제거). */
export function stripInternalIds<T extends Row>(row: T): T {
  const result = row.result && typeof row.result === "object" && !Array.isArray(row.result)
    ? Object.fromEntries(Object.entries(row.result as Record<string, unknown>).map(([k, v]) => [k, withoutUserId(v)]))
    : row.result;
  const attending = Array.isArray(row.attending_members) ? row.attending_members.map(withoutUserId) : row.attending_members;
  return { ...row, result, attending_members: attending };
}
