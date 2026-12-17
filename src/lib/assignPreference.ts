import { POSITION_GROUPS } from "./positions";

/** 포지션 자동 배정에서 쓰는 선호 포지션 규칙: 1지망 → 2지망 → 선호 외 */

export type PositionLine = "GK" | "DEF" | "MID" | "ATT";
export type PreferenceTier = "first" | "second" | "off" | "unset";

interface PrefMember {
  id: string;
  name: string;
  position_1st: string | null;
  position_2nd: string | null;
}

const LINE_OF_GROUP: PositionLine[] = ["GK", "DEF", "MID", "ATT"]; // POSITION_GROUPS 순서와 같다

/** 자리 라벨이 어느 라인(골키퍼·수비·미드필더·공격)인지. 모르는 라벨이면 null */
export function positionGroup(label: string | null | undefined): PositionLine | null {
  if (!label) return null;
  const v = label.trim().toUpperCase();
  const idx = POSITION_GROUPS.findIndex(g => g.values.includes(v));
  return idx >= 0 ? LINE_OF_GROUP[idx] : null;
}

/** 이 선수가 이 자리에 앉으면 몇 지망인지. 선호를 아예 안 적은 사람은 '선호 외'가 아니라 '미지정' */
export function preferenceTier(member: Pick<PrefMember, "position_1st" | "position_2nd">, slotLabel: string): PreferenceTier {
  if (!member.position_1st && !member.position_2nd) return "unset";
  if (member.position_1st === slotLabel) return "first";
  if (member.position_2nd === slotLabel) return "second";
  return "off";
}

export interface PreferenceSummary {
  first: number;
  second: number;
  off: number;
  unset: number;
  /** 선호 외 자리에 선 사람들 (이름, 서 있는 자리, 원래 선호) */
  offList: { name: string; label: string; prefs: string }[];
}

/** 지금 배정(assigned)이 1지망·2지망·선호 외로 각각 몇 명인지. 빈 자리는 세지 않는다 */
export function summarizePreference(
  slots: { id: string; label: string }[],
  assigned: Record<string, PrefMember | null | undefined>,
): PreferenceSummary {
  const sum: PreferenceSummary = { first: 0, second: 0, off: 0, unset: 0, offList: [] };
  for (const slot of slots) {
    const m = assigned[slot.id];
    if (!m) continue;
    const tier = preferenceTier(m, slot.label);
    sum[tier]++;
    if (tier === "off") {
      sum.offList.push({ name: m.name, label: slot.label, prefs: [m.position_1st, m.position_2nd].filter(Boolean).join("/") });
    }
  }
  return sum;
}

/**
 * 1·2지망으로 못 채운 빈 자리를 남은 선수로 채운다 (선호 외 배정).
 * 우선순위: ① 그 자리와 같은 라인을 선호하는 사람 → ② 선호를 안 적은 사람 → ③ 남은 아무나.
 * 라인 우선을 모든 자리에 먼저 적용해서, 앞 자리가 뒷 자리에 어울리는 사람을 가로채지 않게 한다.
 * GK 자리는 기본으로 비워 둔다(골키퍼는 직접 정하도록). 사람 수 = 자리 수인 쿼터 배분 모드만 fillGk로 채운다.
 */
export function fillOffPreference<M extends PrefMember>(
  result: Record<string, M | null>,
  slots: { id: string; label: string }[],
  pool: M[],
  skipSlotIds: Set<string>,
  reservedIds: Set<string>,
  opts: { fillGk?: boolean } = {},
): void {
  const used = new Set(Object.values(result).filter(Boolean).map(m => m!.id));
  const left = pool.filter(m => !used.has(m.id) && !reservedIds.has(m.id));
  const open = slots.filter(s =>
    !result[s.id] && !skipSlotIds.has(s.id) && (opts.fillGk || positionGroup(s.label) !== "GK"),
  );

  const take = (slotId: string, pick: (m: M) => boolean) => {
    const i = left.findIndex(pick);
    if (i < 0) return false;
    result[slotId] = left.splice(i, 1)[0];
    return true;
  };

  const rest: typeof open = [];
  for (const s of open) {
    const line = positionGroup(s.label);
    const ok = line !== null && take(s.id, m => positionGroup(m.position_1st) === line || positionGroup(m.position_2nd) === line);
    if (!ok) rest.push(s);
  }
  const rest2: typeof open = [];
  for (const s of rest) {
    if (!take(s.id, m => !m.position_1st && !m.position_2nd)) rest2.push(s);
  }
  for (const s of rest2) take(s.id, () => true);
}
