// 등번호 현황판: 팀에서 쓰고 있는 번호를 번호별로 묶고, 1~999를 100단위 구간으로 나눠 보여주기 위한 계산.
// 서버가 이미 번호 중복을 막고 있지만(과거에 중복이 들어간 팀도 있음), 화면에서는 중복도 숨기지 않고 둘 다 보여준다.

export const MAX_JERSEY = 999; // src/lib/team.ts 의 MAX_JERSEY_NUMBER 와 같은 값

export interface JerseyMember {
  id: string;
  name: string;
  jersey_number: number | null;
  is_mercenary?: boolean | null;
}

export interface UsedJersey {
  number: number;
  members: { id: string; name: string; is_mercenary: boolean }[];
}

export interface JerseyRange {
  from: number;
  to: number;
  label: string;
}

/** 1~99, 100~199, … 900~999 (10개). 0번은 첫 구간에 같이 보여준다. */
export const JERSEY_RANGES: JerseyRange[] = Array.from({ length: 10 }, (_, i) => {
  const from = i === 0 ? 1 : i * 100;
  const to = i === 0 ? 99 : i * 100 + 99;
  return { from, to, label: `${from}–${to}` };
});

export function rangeOf(n: number): number {
  return Math.min(JERSEY_RANGES.length - 1, Math.floor(n / 100));
}

/** 번호별로 묶어 오름차순. 번호가 없거나 0~999 밖이거나 정수가 아닌 값은 뺀다. */
export function collectUsedJerseys(members: JerseyMember[]): UsedJersey[] {
  const byNumber = new Map<number, UsedJersey>();
  members.forEach(m => {
    const n = m.jersey_number;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MAX_JERSEY) return;
    const cur = byNumber.get(n) ?? { number: n, members: [] };
    cur.members.push({ id: m.id, name: m.name, is_mercenary: !!m.is_mercenary });
    byNumber.set(n, cur);
  });
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

/** 비어 있는 가장 작은 번호 (1번부터). 1~999가 모두 차 있으면 null. */
export function firstFreeJersey(used: UsedJersey[]): number | null {
  const taken = new Set(used.map(u => u.number));
  for (let n = 1; n <= MAX_JERSEY; n++) if (!taken.has(n)) return n;
  return null;
}
