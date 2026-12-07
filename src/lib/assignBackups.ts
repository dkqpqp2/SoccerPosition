// 포지션 배정의 "자리별 후보" 계산. 자리마다 후보1·후보2를 둘 수 있고, 후보는 선발(result)과 따로 저장돼서
// 쿼터 출전 집계(선발만 셈)에 들어가지 않는다. 선발이 못 오면 "투입"으로 후보와 선발이 서로 자리를 바꾼다(맞교체).

type Idd = { id: string };

export const MAX_BACKUPS = 2;

/** 자리 id → [후보1, 후보2]. 후보가 없는 자리는 키 자체가 없다 */
export type BackupSlots<T> = Record<string, [T | null, T | null]>;

/**
 * 저장·표시 전에 후보 목록을 정리한다.
 * - 포메이션에 없는 자리는 버린다(포메이션을 바꾼 경우)
 * - 지금 선발로 뛰는 사람은 후보에서 뺀다(다른 자리 선발로 올렸거나, 투입돼서 선발이 된 경우)
 * - 한 자리에서 같은 사람이 후보1·후보2에 같이 있으면 앞쪽만 남긴다
 * 같은 사람이 서로 다른 자리의 후보를 겸하는 건 허용한다.
 */
export function normalizeBackups<T extends Idd>(
  raw: Record<string, (T | null | undefined)[]> | null | undefined,
  assigned: Record<string, Idd | null | undefined>,
  slotIds: string[]
): BackupSlots<T> {
  const starters = new Set<string>();
  for (const m of Object.values(assigned)) if (m) starters.add(m.id);
  const validSlots = new Set(slotIds);
  const out: BackupSlots<T> = {};
  for (const [slotId, list] of Object.entries(raw ?? {})) {
    if (!validSlots.has(slotId) || !Array.isArray(list)) continue;
    const seen = new Set<string>();
    const pair: [T | null, T | null] = [null, null];
    for (let i = 0; i < MAX_BACKUPS; i++) {
      const m = list[i];
      if (m && !starters.has(m.id) && !seen.has(m.id)) {
        pair[i] = m;
        seen.add(m.id);
      }
    }
    if (pair[0] || pair[1]) out[slotId] = pair;
  }
  return out;
}

/** 한 자리의 후보 한 칸(idx 0 = 후보1, 1 = 후보2)을 바꾼다. member가 null이면 그 칸을 비운다 */
export function setBackup<T extends Idd>(backups: BackupSlots<T>, slotId: string, idx: 0 | 1, member: T | null): BackupSlots<T> {
  const cur = backups[slotId] ?? [null, null];
  const next: [T | null, T | null] = [cur[0], cur[1]];
  next[idx] = member;
  const other = idx === 0 ? 1 : 0;
  if (member && next[other]?.id === member.id) next[other] = null; // 같은 사람이 두 칸에 중복되지 않게
  const out = { ...backups };
  if (next[0] || next[1]) out[slotId] = next;
  else delete out[slotId];
  return out;
}

/**
 * 후보를 그 자리 선발로 투입한다. 원래 선발은 투입된 후보가 있던 후보 칸으로 내려간다(맞교체).
 * 선발이 비어 있던 자리면 후보만 올라가고 그 후보 칸은 빈다. 그 칸에 후보가 없으면 null.
 */
export function substituteBackup<T extends Idd>(
  assigned: Record<string, T | null>,
  backups: BackupSlots<T>,
  slotId: string,
  idx: 0 | 1
): { assigned: Record<string, T | null>; backups: BackupSlots<T> } | null {
  const incoming = backups[slotId]?.[idx];
  if (!incoming) return null;
  const outgoing = assigned[slotId] ?? null;
  return {
    assigned: { ...assigned, [slotId]: incoming },
    backups: setBackup(backups, slotId, idx, outgoing),
  };
}

/** 이 팀원이 후보로 올라 있는 자리들(자리 id 목록) */
export function backupSlotsOf<T extends Idd>(backups: BackupSlots<T>, memberId: string): string[] {
  return Object.entries(backups).filter(([, pair]) => pair.some(m => m?.id === memberId)).map(([slotId]) => slotId);
}
