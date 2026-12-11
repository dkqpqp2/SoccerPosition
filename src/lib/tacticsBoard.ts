// 전술판의 데이터 모양과 그리기 도우미 — 전술판 페이지(/tactics/[id])와 팀 라운지의 전술 설명 화면이 함께 쓴다.
// 서버/브라우저 어디서든 쓸 수 있게 순수 함수만 둔다(React·DB 의존 없음).

// 전술판 화면: 전체 코트(full) 또는 한쪽 골대만 보이는 반코트(half).
// 좌표는 둘 다 0~100이고, 세로 거리를 재생 속도·거리 계산에 반영할 때 쓰는 가로 대비 세로 비율이 다르다.
export type BoardView = "full" | "half";
export const PITCH_ASPECT: Record<BoardView, number> = { full: 1.4, half: 0.8 };

/** 밖에서 온 값(DB, 요청)을 믿지 않고 화면 종류로 정리 — "half"만 반코트, 나머지는 전체 코트 */
export function normalizeView(v: unknown): BoardView {
  return v === "half" ? "half" : "full";
}

// 압박 강도: 재생할 때 상대 선수가 공 쪽으로 자동으로 얼마나 따라 움직이는지 (전체 코트 전술판에만 적용)
export type PressLevel = "none" | "weak" | "medium" | "strong";
export const PRESS_LEVELS: readonly PressLevel[] = ["none", "weak", "medium", "strong"];
export const PRESS_LABELS: Record<PressLevel, string> = { none: "없음", weak: "약", medium: "중", strong: "강" };
export const MAX_DESCRIPTION = 1000;

export function isPressLevel(v: unknown): v is PressLevel {
  return typeof v === "string" && (PRESS_LEVELS as readonly string[]).includes(v);
}

/** 전술 설명 글 정리: 문자열이 아니면 null(바꾸지 않음), 문자열이면 앞뒤 공백을 지우고 MAX_DESCRIPTION자까지만 */
export function clampDescription(v: unknown): string | null {
  return typeof v === "string" ? v.trim().slice(0, MAX_DESCRIPTION) : null;
}

/** 밖에서 온 값(DB, 요청)을 믿지 않고 압박 강도로 정리 — 모르는 값은 "none" */
export function normalizePress(v: unknown): PressLevel {
  return isPressLevel(v) ? v : "none";
}

export type LineMode = "curve" | "straight";
export type LineType = "move" | "pass";

export const LINE_COLORS: Record<LineType, string> = { move: "#f87171", pass: "#60a5fa" };
// 상대 선수가 따라가는 움직임 화살표는 우리 쪽과 헷갈리지 않게 회색 점선으로 그린다
export const OPP_LINE_COLOR = "#cbd5e1";
export const LINE_LABELS: Record<LineType, string> = { move: "움직임", pass: "패스" };

export interface Arrow {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mode: LineMode;
  type: LineType;
  caption?: string; // 재생 중 이 단계에 보여 줄 설명(최대 MAX_CAPTION자)
}

export interface Token {
  id: string;
  x: number;
  y: number;
  team: "us" | "opp" | "ball";
  label?: string;
  pos?: string; // 포지션 코드(GK/CB/CM/ST 등) — label이 선수 이름으로 바뀌어도 색상 구분용으로 유지
  posManual?: boolean; // 사용자가 직접 고른 포지션이면 true — 드래그해도 구역에 따라 자동으로 안 바뀜
  note?: string; // 이 선수에게 바라는 움직임 메모(최대 MAX_NOTE자)
}

// assign 페이지와 동일한 포지션별 색상 규칙 (GK 주황 / 수비 파랑 / 공격 빨강 / 미드필드 초록)
export function positionColor(pos?: string) {
  const p = (pos ?? "").toUpperCase();
  if (p === "GK") return { bg: "#f59e0b", border: "#fbbf24", color: "#111827" };
  if (/^(CB|LB|RB|LWB|RWB|SW|DC|DL|DR|WB|FB)/.test(p)) return { bg: "#3b82f6", border: "#60a5fa", color: "#ffffff" };
  if (/^(ST|CF|SS|LW|RW|LF|RF|FW|ATT|WG|CW)/.test(p)) return { bg: "#ef4444", border: "#f87171", color: "#ffffff" };
  return { bg: "#10b981", border: "#34d399", color: "#111827" };
}

export function controlPoint(a: { x1: number; y1: number; x2: number; y2: number }) {
  const mx = (a.x1 + a.x2) / 2;
  const my = (a.y1 + a.y2) / 2;
  const dx = a.x2 - a.x1;
  const dy = a.y2 - a.y1;
  const len = Math.hypot(dx, dy) || 1;
  const offset = len * 0.2;
  return { cx: mx + (-dy / len) * offset, cy: my + (dx / len) * offset };
}

export function arrowPath(a: { x1: number; y1: number; x2: number; y2: number; mode: LineMode }) {
  if (a.mode === "straight") return `M ${a.x1} ${a.y1} L ${a.x2} ${a.y2}`;
  const { cx, cy } = controlPoint(a);
  return `M ${a.x1} ${a.y1} Q ${cx} ${cy} ${a.x2} ${a.y2}`;
}

// 화살표 번호 라벨을 놓을 위치 — 직선은 중점, 곡선은 베지어 곡선의 실제 중점(t=0.5)
export function arrowLabelPos(a: { x1: number; y1: number; x2: number; y2: number; mode: LineMode }) {
  if (a.mode === "straight") return { x: (a.x1 + a.x2) / 2, y: (a.y1 + a.y2) / 2 };
  const { cx, cy } = controlPoint(a);
  return { x: 0.25 * a.x1 + 0.5 * cx + 0.25 * a.x2, y: 0.25 * a.y1 + 0.5 * cy + 0.25 * a.y2 };
}

// ── 라운지에서 설명하는 사람이 방 전체에 보여 주는 "지금 이 전술판" ──

/** 한 판에 올릴 수 있는 최대 개수 — 접속 상태에 실어 보내는 크기를 제한하고, 받는 쪽도 이 수를 넘는 값은 버린다 */
export const MAX_TOKENS = 40;
export const MAX_ARROWS = 40;
const MAX_TITLE = 24;
export const MAX_NOTE = 60;
export const MAX_CAPTION = 40;

/** 방 전체에 보여 주는 전술판 (선수 말·화살표). DB에 저장하지 않는다. */
export type BoardSnapshot = { title: string; tokens: Token[]; arrows: Arrow[] };

const clampNum = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;

/**
 * 밖에서 온 값(다른 접속자가 보낸 것, 저장된 전술판)을 믿지 않고 정리한다.
 * 숫자는 0~100으로 맞추고, 정해진 값(팀·선 종류)이 아니면 그 항목을 버리고, 개수·글자 수를 제한한다.
 * 객체가 아니면 null.
 */
export function sanitizeBoard(raw: unknown): BoardSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const tokens: Token[] = [];
  const tokenIds = new Set<string>();
  if (Array.isArray(r.tokens)) {
    for (const t of r.tokens.slice(0, MAX_TOKENS)) {
      if (!t || typeof t !== "object") continue;
      const o = t as Record<string, unknown>;
      const x = clampNum(o.x, 0, 100);
      const y = clampNum(o.y, 0, 100);
      const team = o.team === "us" || o.team === "opp" || o.team === "ball" ? o.team : null;
      if (typeof o.id !== "string" || !o.id || x === null || y === null || team === null) continue;
      const id = o.id.slice(0, 24);
      if (tokenIds.has(id)) continue;
      tokenIds.add(id);
      tokens.push({
        id,
        x,
        y,
        team,
        ...(typeof o.label === "string" ? { label: o.label.slice(0, 6) } : {}),
        ...(typeof o.pos === "string" ? { pos: o.pos.slice(0, 6) } : {}),
        ...(typeof o.note === "string" ? { note: o.note.slice(0, MAX_NOTE) } : {}),
      });
    }
  }

  const arrows: Arrow[] = [];
  const arrowIds = new Set<string>();
  if (Array.isArray(r.arrows)) {
    for (const a of r.arrows.slice(0, MAX_ARROWS)) {
      if (!a || typeof a !== "object") continue;
      const o = a as Record<string, unknown>;
      const x1 = clampNum(o.x1, 0, 100);
      const y1 = clampNum(o.y1, 0, 100);
      const x2 = clampNum(o.x2, 0, 100);
      const y2 = clampNum(o.y2, 0, 100);
      const type = o.type === "move" || o.type === "pass" ? o.type : null;
      if (typeof o.id !== "string" || !o.id || x1 === null || y1 === null || x2 === null || y2 === null || type === null) continue;
      const id = o.id.slice(0, 24);
      if (arrowIds.has(id)) continue;
      arrowIds.add(id);
      arrows.push({
        id, x1, y1, x2, y2, type, mode: o.mode === "straight" ? "straight" : "curve",
        ...(typeof o.caption === "string" ? { caption: o.caption.slice(0, MAX_CAPTION) } : {}),
      });
    }
  }

  return { title: typeof r.title === "string" ? r.title.slice(0, MAX_TITLE) : "", tokens, arrows };
}

/** 화면 종류 값이 full/half 중 하나인지 (저장 요청 검증용) */
export function isViewValue(v: unknown): v is BoardView {
  return v === "full" || v === "half";
}

/**
 * 전술판 저장 요청의 말·화살표에서 역할 메모(note)·단계 설명(caption)만 길이를 제한한다.
 * 문자열이 아니면 그 필드를 지우고, 다른 필드와 객체가 아닌 항목은 그대로 둔다(입력 객체는 바꾸지 않음).
 */
export function clampTexts(tokens: unknown[], arrows: unknown[]): { tokens: unknown[]; arrows: unknown[] } {
  const clampField = (item: unknown, field: "note" | "caption", max: number): unknown => {
    if (!item || typeof item !== "object" || Array.isArray(item) || !(field in item)) return item;
    const { [field]: value, ...rest } = item as Record<string, unknown>;
    return typeof value === "string" ? { ...rest, [field]: value.slice(0, max) } : rest;
  };
  return {
    tokens: tokens.map(t => clampField(t, "note", MAX_NOTE)),
    arrows: arrows.map(a => clampField(a, "caption", MAX_CAPTION)),
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 보내기 전에 좌표를 소수 첫째 자리로 줄이고 필요한 항목만 남긴다(접속 상태에 실리는 크기를 줄이는 용도) */
export function compactBoard(b: BoardSnapshot): BoardSnapshot {
  return {
    title: b.title,
    tokens: b.tokens.map(t => ({
      id: t.id,
      x: round1(t.x),
      y: round1(t.y),
      team: t.team,
      ...(t.label !== undefined ? { label: t.label } : {}),
      ...(t.pos !== undefined ? { pos: t.pos } : {}),
    })),
    arrows: b.arrows.map(a => ({ id: a.id, x1: round1(a.x1), y1: round1(a.y1), x2: round1(a.x2), y2: round1(a.y2), mode: a.mode, type: a.type })),
  };
}

/** 공개 공유 링크로 내보내는 전술판. 팀 id·작성자 같은 내부 값과 선수별 역할 메모(note)는 넣지 않는다. */
export interface PublicBoard {
  id: string;
  title: string;
  formation_name: string;
  view: BoardView;
  press_level: PressLevel;
  description: string;
  tokens: Token[];
  arrows: Arrow[];
}

/** DB 행을 공개용으로 정리한다. 값은 믿지 않고 다시 검사하며, 행이 객체가 아니면 null. */
export function publicBoardPayload(row: unknown): PublicBoard | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const board = sanitizeBoard(r);
  if (!board) return null;
  return {
    id: typeof r.id === "string" ? r.id : "",
    title: typeof r.title === "string" ? r.title.slice(0, 60) : "",
    formation_name: typeof r.formation_name === "string" ? r.formation_name.slice(0, 40) : "",
    view: normalizeView(r.view),
    press_level: normalizePress(r.press_level),
    description: typeof r.description === "string" ? r.description.slice(0, MAX_DESCRIPTION) : "",
    tokens: board.tokens.map(t => { const { note: _note, ...rest } = t; return rest; }),
    arrows: board.arrows,
  };
}
