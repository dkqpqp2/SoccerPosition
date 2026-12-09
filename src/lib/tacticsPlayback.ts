import type { Arrow, PressLevel, Token } from "@/lib/tacticsBoard";

/**
 * 전술판 재생 계산. 전술판 페이지와 팀 라운지의 전술 설명이 똑같이 움직이도록 한 곳에서 계산한다.
 * 화살표(움직임·패스)를 단계로 묶고, 시간이 흐른 만큼 선수·공이 어디에 있는지를 돌려준다. 화면 그리기·타이머는 쓰는 쪽이 맡는다.
 */

// 단계 길이는 거리에 비례: 공은 BALL_SPEED, 선수는 PLAYER_SPEED로 가는 시간 중 더 오래 걸리는 쪽에 맞춰
// 같은 번호의 움직임·패스가 동시에 도착함 (속도 단위: 피치 가로 % / 초)
const BALL_SPEED = 45;
const PLAYER_SPEED = 25;
const MIN_STEP_MS = 800;
const MAX_STEP_MS = 3500;
const EMPTY_STEP_MS = 300;
const MOVER_MAX_DIST = 14; // 움직임 화살표 시작점에서 이 거리(피치 가로 % 기준) 안의 가장 가까운 선수가 그 화살표를 따라 움직임
// 압박 강도별 자동 움직임: 공이 도착하는 곳 가까이의 상대 N명이 거리의 ratio만큼 다가가고(한 단계 최대 cap),
// 강일 때는 나머지 상대(골키퍼 제외)도 조금(blockRatio) 공 쪽으로 쏠린다. 거리는 피치 가로 % 기준(세로는 aspect 반영)
const PRESS: Record<Exclude<PressLevel, "none">, { count: number; ratio: number; cap: number; blockRatio: number }> = {
  weak: { count: 2, ratio: 0.25, cap: 10, blockRatio: 0 },
  medium: { count: 3, ratio: 0.35, cap: 14, blockRatio: 0 },
  strong: { count: 5, ratio: 0.5, cap: 18, blockRatio: 0.12 },
};
const PRESS_SKIP_DIST = 4; // 이미 공 도착점 가까이에 있는 선수는 안 움직임
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

type PlaybackArrow = Pick<Arrow, "x1" | "y1" | "x2" | "y2" | "mode">;

export type Positions = Record<string, { x: number; y: number }>;

export interface PlaybackStep {
  moves: { tokenId: string; arrow: Arrow }[];
  pass?: { arrow: Arrow };
  durationMs: number;
}

// 세로 거리에는 코트의 세로/가로 비율(aspect)을 곱하고(전체 코트 1.4, 반코트 0.8), 곡선은 직선보다 조금 더 길게 침
function arrowLength(a: PlaybackArrow, aspect: number) {
  return Math.hypot(a.x2 - a.x1, (a.y2 - a.y1) * aspect) * (a.mode === "curve" ? 1.1 : 1);
}

function pointOnArrow(a: PlaybackArrow, t: number) {
  if (a.mode === "straight") return { x: a.x1 + (a.x2 - a.x1) * t, y: a.y1 + (a.y2 - a.y1) * t };
  const dx = a.x2 - a.x1;
  const dy = a.y2 - a.y1;
  const len = Math.hypot(dx, dy) || 1;
  const cx = (a.x1 + a.x2) / 2 + (-dy / len) * len * 0.2;
  const cy = (a.y1 + a.y2) / 2 + (dx / len) * len * 0.2;
  const u = 1 - t;
  return { x: u * u * a.x1 + 2 * u * t * cx + t * t * a.x2, y: u * u * a.y1 + 2 * u * t * cy + t * t * a.y2 };
}

// 같은 번호의 움직임·패스를 한 단계로 묶음. 움직임은 시작점에서 가장 가까운 선수(이전 단계 이동 결과 기준)가 따라가고,
// 패스는 공 토큰이 있을 때만 재생됨
// 단계는 공이 가는 패스 순서대로 만들고, 도착 지점이 그 패스 끝점 근처인 움직임을 같은 단계에 묶어서
// 공과 선수가 같은 시간에 같은 지점으로 도착하게 함. 어떤 패스와도 안 맞는 움직임은 번호 순서대로
// 같은 번호의 단계에 붙이고(없으면 새 단계), 움직임은 시작점에서 가장 가까운 선수(이전 단계 이동 결과 기준)가 따라감
export function buildPlaybackSteps(tokens: Token[], arrows: Arrow[], aspect = 1.4, press: PressLevel = "none"): PlaybackStep[] {
  const moves = arrows.filter(a => a.type === "move");
  const ballExists = tokens.some(t => t.team === "ball");
  const passes = ballExists ? arrows.filter(a => a.type === "pass") : [];
  const cur: Positions = {};
  tokens.forEach(t => { cur[t.id] = { x: t.x, y: t.y }; });

  const steps: PlaybackStep[] = passes.map(p => ({ moves: [], pass: { arrow: p }, durationMs: EMPTY_STEP_MS }));
  const stepMoves: Arrow[][] = steps.map(() => []);
  const unpaired: Arrow[] = [];
  for (const m of moves) {
    let bestJ = -1;
    let bestD = Infinity;
    passes.forEach((p, j) => {
      const d = Math.hypot(p.x2 - m.x2, (p.y2 - m.y2) * aspect);
      if (d <= MOVER_MAX_DIST && d < bestD) { bestD = d; bestJ = j; }
    });
    if (bestJ >= 0) stepMoves[bestJ].push(m);
    else unpaired.push(m);
  }
  unpaired.forEach((m, u) => {
    while (steps.length <= u) { steps.push({ moves: [], durationMs: EMPTY_STEP_MS }); stepMoves.push([]); }
    stepMoves[u].push(m);
  });

  steps.forEach((step, i) => {
    for (const m of stepMoves[i]) {
      let best: { id: string; d: number } | null = null;
      for (const t of tokens) {
        if (t.team === "ball") continue;
        const d = Math.hypot(cur[t.id].x - m.x1, (cur[t.id].y - m.y1) * aspect);
        if (d <= MOVER_MAX_DIST && (!best || d < best.d)) best = { id: t.id, d };
      }
      if (best) {
        step.moves.push({ tokenId: best.id, arrow: m });
        cur[best.id] = { x: m.x2, y: m.y2 };
      }
    }
    // 공이 그 단계에서 움직이는 선수 중 가장 가까운 도착점에 정확히 도착하게 맞춤
    if (step.pass) {
      const pa = step.pass.arrow;
      let target: Arrow | null = null;
      let targetD = Infinity;
      for (const mv of step.moves) {
        const d = Math.hypot(pa.x2 - mv.arrow.x2, (pa.y2 - mv.arrow.y2) * aspect);
        if (d <= MOVER_MAX_DIST && d < targetD) { targetD = d; target = mv.arrow; }
      }
      if (target) step.pass = { arrow: { ...pa, x2: target.x2, y2: target.y2 } };
    }
    const needMs = Math.max(
      step.pass ? (arrowLength(step.pass.arrow, aspect) / BALL_SPEED) * 1000 : 0,
      ...step.moves.map(mv => (arrowLength(mv.arrow, aspect) / PLAYER_SPEED) * 1000),
    );
    if (needMs > 0) step.durationMs = Math.min(MAX_STEP_MS, Math.max(MIN_STEP_MS, needMs));
  });
  if (press !== "none") addPressMoves(steps, tokens, aspect, press);
  return steps;
}

// 공이 가는 단계마다 상대 선수를 공 도착점 쪽으로 자동으로 움직인다. 직접 그린 화살표를 따라가는 선수는 건드리지 않는다.
function addPressMoves(steps: PlaybackStep[], tokens: Token[], aspect: number, press: Exclude<PressLevel, "none">) {
  const cfg = PRESS[press];
  const explicit = new Set(steps.flatMap(s => s.moves.map(m => m.tokenId)));
  const cur: Positions = {};
  const pool = tokens.filter(t => t.team === "opp" && t.label !== "GK" && !explicit.has(t.id));
  pool.forEach(t => { cur[t.id] = { x: t.x, y: t.y }; });
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, (a.y - b.y) * aspect);

  steps.forEach((step, i) => {
    if (!step.pass) return;
    const target = { x: step.pass.arrow.x2, y: step.pass.arrow.y2 };
    const ranked = pool.filter(t => dist(cur[t.id], target) > PRESS_SKIP_DIST).sort((a, b) => dist(cur[a.id], target) - dist(cur[b.id], target));
    ranked.forEach((t, rank) => {
      const ratio = rank < cfg.count ? cfg.ratio : cfg.blockRatio;
      if (ratio <= 0) return;
      const from = cur[t.id];
      const d = dist(from, target);
      const travel = Math.min(d * ratio, cfg.cap);
      const k = travel / d;
      const to = { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k };
      step.moves.push({ tokenId: t.id, arrow: { id: `press-${i}-${t.id}`, x1: from.x, y1: from.y, x2: to.x, y2: to.y, mode: "straight", type: "move" } });
      cur[t.id] = to;
    });
  });
}

/** 재생할 때 상대 선수가 따라가는 움직임 화살표의 id — 화면에서 우리 쪽 화살표와 다르게 그리려고 쓴다 */
export function opponentMoveArrowIds(tokens: Token[], arrows: Arrow[], aspect = 1.4): Set<string> {
  const team = new Map(tokens.map(t => [t.id, t.team] as const));
  const ids = new Set<string>();
  for (const step of buildPlaybackSteps(tokens, arrows, aspect)) {
    for (const m of step.moves) if (team.get(m.tokenId) === "opp") ids.add(m.arrow.id);
  }
  return ids;
}

export function playbackTotalMs(steps: PlaybackStep[]): number {
  return steps.reduce((sum, s) => sum + s.durationMs, 0);
}

/** 재생 시간(elapsedMs)에 해당하는 단계 index. 끝났으면 마지막 단계, 단계가 없으면 0. */
export function stepIndexAt(steps: PlaybackStep[], elapsedMs: number): number {
  let end = 0;
  for (let i = 0; i < steps.length; i++) {
    end += steps[i].durationMs;
    if (elapsedMs < end) return i;
  }
  return Math.max(0, steps.length - 1);
}

/** 한 단계에 보여 줄 설명: 패스 화살표의 설명 → 없으면 움직임 화살표 중 설명이 있는 첫 번째 → 없으면 "" */
export function stepCaption(step: PlaybackStep): string {
  const fromPass = step.pass?.arrow.caption?.trim();
  if (fromPass) return fromPass;
  for (const m of step.moves) {
    const c = m.arrow.caption?.trim();
    if (c) return c;
  }
  return "";
}

/** 재생을 시작하고 elapsedMs가 지났을 때 모든 말(선수·상대·공)의 위치. 끝나면 모두 도착한 위치. */
export function positionsAt(steps: PlaybackStep[], tokens: Token[], elapsedMs: number): Positions {
  const ballId = tokens.find(t => t.team === "ball")?.id;
  const pos: Positions = {};
  tokens.forEach(t => { pos[t.id] = { x: t.x, y: t.y }; });
  const done = elapsedMs >= playbackTotalMs(steps);
  let stepStart = 0;
  for (const s of steps) {
    const local = elapsedMs - stepStart;
    stepStart += s.durationMs;
    const prog = done || local >= s.durationMs ? 1 : local <= 0 ? 0 : ease(local / s.durationMs);
    if (prog === 0) continue;
    s.moves.forEach(mv => { pos[mv.tokenId] = pointOnArrow(mv.arrow, prog); });
    if (s.pass && ballId) pos[ballId] = pointOnArrow(s.pass.arrow, prog);
  }
  return pos;
}
