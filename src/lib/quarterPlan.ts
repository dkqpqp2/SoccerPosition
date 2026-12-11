// 쿼터 배분 계획: 누가 몇 쿼터를 뛰고 어느 쿼터에 쉬는지를 미리 정한다. DB·화면과 무관한 순수 계산.
//
// 1) 용병 최소 쿼터를 먼저 보장한 뒤, 남는 자리는 "받은 쿼터 ÷ 가중치"가 가장 작은 사람부터 한 쿼터씩 준다(정규 우선).
//    한 쿼터를 줄 때마다 그 사람을 실제로 시간표에 넣을 수 있는지(쿼터마다 정확히 fieldSize명, "N쿼터까지"는 그 안에서만)를
//    최대유량의 증가 경로로 확인하므로, 결과는 항상 시간표로 만들어진다.
// 2) 연속으로 쉬는 사람이 없도록 서로 쿼터를 바꿔 치기해 다듬는다.

export interface PlanPlayer {
  id: string;
  isMercenary: boolean;
  /** 이 쿼터(1부터)까지만 뛸 수 있음. null/undefined면 끝까지 */
  until?: number | null;
}

export interface PlanOptions {
  quarters: number;
  fieldSize: number; // 한 쿼터에 필드에서 뛰는 인원(포메이션 자리 수)
  regularWeight: number;
  mercenaryWeight: number;
  mercenaryMin: number; // 용병 최소 출전 쿼터
}

export interface QuarterPlan {
  quarters: number;
  fieldSize: number;
  counts: Record<string, number>; // 선수별 출전 쿼터 수
  available: Record<string, boolean[]>; // 선수별·쿼터별 그 쿼터에 있을 수 있는지(일찍 가면 false)
  plays: Record<string, boolean[]>; // 선수별·쿼터별 출전 여부
}

export type PlanResult = { ok: true; plan: QuarterPlan } | { ok: false; error: string };

export const MAX_PLAN_QUARTERS = 8;

function validateOptions(o: PlanOptions): string | null {
  if (!Number.isInteger(o.quarters) || o.quarters < 1 || o.quarters > MAX_PLAN_QUARTERS) return `쿼터 수는 1~${MAX_PLAN_QUARTERS} 사이로 정해 주세요.`;
  if (!Number.isInteger(o.fieldSize) || o.fieldSize < 1) return "한 쿼터에 뛰는 인원을 알 수 없어요.";
  if (!(o.regularWeight > 0) || !(o.mercenaryWeight > 0) || !Number.isFinite(o.regularWeight) || !Number.isFinite(o.mercenaryWeight)) return "가중치는 0보다 커야 해요.";
  if (!Number.isInteger(o.mercenaryMin) || o.mercenaryMin < 0 || o.mercenaryMin > o.quarters) return "용병 최소 쿼터가 올바르지 않아요.";
  return null;
}

/** 증가 경로 하나를 찾아 흘린다(너비 우선). 흘렸으면 true. cap은 잔여 용량 행렬 */
function augment(cap: number[][], s: number, t: number): boolean {
  const n = cap.length;
  const prev = new Array<number>(n).fill(-1);
  prev[s] = s;
  const queue = [s];
  for (let h = 0; h < queue.length && prev[t] === -1; h++) {
    const u = queue[h];
    for (let v = 0; v < n; v++) {
      if (prev[v] === -1 && cap[u][v] > 0) { prev[v] = u; queue.push(v); }
    }
  }
  if (prev[t] === -1) return false;
  for (let v = t; v !== s; v = prev[v]) { cap[prev[v]][v] -= 1; cap[v][prev[v]] += 1; }
  return true;
}

interface Built { counts: number[]; cap: number[][]; }

/**
 * 선수별 출전 쿼터를 정하면서 시간표(흐름)도 같이 만든다.
 * 먼저 mins만큼 보장(못 하면 null), 그다음 가중치 순으로 한 쿼터씩 더한다.
 */
function build(n: number, Q: number, F: number, available: boolean[][], mins: number[], weights: number[]): Built | null {
  const S = 0, T = n + Q + 1;
  const cap: number[][] = Array.from({ length: T + 1 }, () => new Array<number>(T + 1).fill(0));
  for (let i = 0; i < n; i++) for (let q = 0; q < Q; q++) if (available[i][q]) cap[1 + i][1 + n + q] = 1;
  for (let q = 0; q < Q; q++) cap[1 + n + q][T] = F;
  const counts = new Array<number>(n).fill(0);
  const total = Q * F;

  /** i에게 한 쿼터 더: S→i 용량을 1 늘려 보고, 경로가 없으면 되돌린다 */
  const give = (i: number): boolean => {
    cap[S][1 + i] += 1;
    if (augment(cap, S, T)) { counts[i]++; return true; }
    cap[S][1 + i] -= 1;
    return false;
  };

  for (let round = 1; round <= Q; round++) {
    for (let i = 0; i < n; i++) if (mins[i] >= round && !give(i)) return null;
  }
  let filled = counts.reduce((a, b) => a + b, 0);
  while (filled < total) {
    const order = counts.map((_, i) => i)
      .filter(i => counts[i] < Q)
      .sort((a, b) => {
        const ra = counts[a] / weights[a];
        const rb = counts[b] / weights[b];
        if (Math.abs(ra - rb) > 1e-9) return ra - rb;
        return weights[b] - weights[a] || a - b;
      });
    let gave = false;
    for (const i of order) { if (give(i)) { gave = true; break; } }
    if (!gave) break;
    filled++;
  }
  return filled === total ? { counts, cap } : null;
}

/** 쉬는 쿼터가 연속인 (선수, 구간) 개수 — 일찍 가서 못 뛰는 쿼터는 "쉼"으로 세지 않는다 */
function consecutiveRests(plays: boolean[][], available: boolean[][]): number {
  let n = 0;
  for (let i = 0; i < plays.length; i++) {
    for (let q = 0; q + 1 < plays[i].length; q++) {
      if (available[i][q] && available[i][q + 1] && !plays[i][q] && !plays[i][q + 1]) n++;
    }
  }
  return n;
}

/** 두 선수가 서로 맞바꿀 수 있는 쿼터 쌍을 찾아, 연속 휴식이 줄어드는 교환만 적용한다 */
function spreadRests(plays: boolean[][], available: boolean[][]): void {
  const n = plays.length;
  const Q = plays[0]?.length ?? 0;
  let best = consecutiveRests(plays, available);
  for (let pass = 0; pass < 200 && best > 0; pass++) {
    let improved = false;
    for (let a = 0; a < Q && !improved; a++) {
      for (let b = 0; b < Q && !improved; b++) {
        if (a === b) continue;
        for (let i = 0; i < n && !improved; i++) {
          if (!(plays[i][a] && !plays[i][b] && available[i][b])) continue;
          for (let j = 0; j < n; j++) {
            if (j === i || !(plays[j][b] && !plays[j][a] && available[j][a])) continue;
            plays[i][a] = false; plays[i][b] = true; plays[j][a] = true; plays[j][b] = false;
            const now = consecutiveRests(plays, available);
            if (now < best) { best = now; improved = true; break; }
            plays[i][a] = true; plays[i][b] = false; plays[j][a] = false; plays[j][b] = true;
          }
        }
      }
    }
    if (!improved) break;
  }
}

export function planQuarters(players: PlanPlayer[], opts: PlanOptions): PlanResult {
  const bad = validateOptions(opts);
  if (bad) return { ok: false, error: bad };
  const { quarters: Q, fieldSize: F } = opts;
  const n = players.length;
  if (n < F) return { ok: false, error: `한 쿼터에 ${F}명이 뛰어야 해서 최소 ${F}명이 필요해요 (지금 ${n}명).` };

  const available = players.map(p => Array.from({ length: Q }, (_, q) => !p.until || p.until > q));
  for (let q = 0; q < Q; q++) {
    const pool = available.filter(a => a[q]).length;
    if (pool < F) return { ok: false, error: `${q + 1}쿼터에 뛸 수 있는 사람이 ${pool}명뿐이라 ${F}명을 채울 수 없어요. "N쿼터까지" 설정을 확인해 주세요.` };
  }

  const total = Q * F;
  const caps = available.map(a => a.filter(Boolean).length);
  const mercMins = players.map((p, i) => (p.isMercenary ? Math.min(opts.mercenaryMin, caps[i]) : 0));
  // 정규 팀원도 최소 1쿼터는 뛰게 한다. 자리가 모자라거나 시간표가 안 나오면 그 보장은 접는다
  const withRegular = mercMins.map((m, i) => m + (!players[i].isMercenary && caps[i] > 0 ? 1 : 0));
  const weights = players.map(p => (p.isMercenary ? opts.mercenaryWeight : opts.regularWeight));

  const built = build(n, Q, F, available, withRegular, weights) ?? build(n, Q, F, available, mercMins, weights);
  if (!built) {
    const need = mercMins.reduce((a, b) => a + b, 0);
    return { ok: false, error: `용병 최소 ${opts.mercenaryMin}쿼터를 모두 보장할 수 없어요 (필요 ${need}자리 / 전체 ${total}자리). 용병 최소 쿼터를 낮추거나 인원·"N쿼터까지" 설정을 확인해 주세요.` };
  }

  const plays = players.map((_, i) => Array.from({ length: Q }, (_, q) => available[i][q] && built.cap[1 + i][1 + n + q] === 0));
  spreadRests(plays, available);

  const plan: QuarterPlan = { quarters: Q, fieldSize: F, counts: {}, available: {}, plays: {} };
  players.forEach((p, i) => {
    plan.available[p.id] = available[i];
    plan.plays[p.id] = plays[i];
    plan.counts[p.id] = plays[i].filter(Boolean).length;
  });
  return { ok: true, plan };
}

/** 그 쿼터(0부터)에 현장에 있는 사람(출전 + 휴식) — 배정 화면의 "참가 인원"에 해당 */
export function quarterPool(plan: QuarterPlan, q: number): string[] {
  return Object.keys(plan.available).filter(id => plan.available[id][q]);
}

/** 그 쿼터에 뛰는 사람 */
export function quarterPlayers(plan: QuarterPlan, q: number): string[] {
  return Object.keys(plan.plays).filter(id => plan.available[id][q] && plan.plays[id][q]);
}

/** 그 쿼터에 현장에 있지만 쉬는 사람 */
export function quarterBench(plan: QuarterPlan, q: number): string[] {
  return Object.keys(plan.plays).filter(id => plan.available[id][q] && !plan.plays[id][q]);
}

/** 손으로 고친 뒤 인원이 fieldSize와 다른 쿼터(0부터) 목록 */
export function quarterProblems(plan: QuarterPlan): number[] {
  const bad: number[] = [];
  for (let q = 0; q < plan.quarters; q++) if (quarterPlayers(plan, q).length !== plan.fieldSize) bad.push(q);
  return bad;
}

/** 한 칸(선수·쿼터)의 출전/휴식을 뒤집는다. 그 쿼터에 없는 사람은 못 바꾼다 */
export function togglePlay(plan: QuarterPlan, id: string, q: number): QuarterPlan {
  if (!plan.available[id]?.[q]) return plan;
  const row = plan.plays[id].map((v, i) => (i === q ? !v : v));
  return {
    ...plan,
    plays: { ...plan.plays, [id]: row },
    counts: { ...plan.counts, [id]: row.filter(Boolean).length },
  };
}
