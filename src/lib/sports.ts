// 팀 종목: 'soccer'(축구·풋살) | 'baseball'. DB의 teams.sport가 null이면 "아직 안 고름"(새 팀의 팀장에게 선택 화면을 보여준다).
// 종목이 비어 있거나 알 수 없는 값이어도 화면은 축구와 똑같이 동작해야 한다 → effectiveSport.

export type Sport = "soccer" | "baseball";

const SPORTS: readonly Sport[] = ["soccer", "baseball"];

/** DB 값을 종목으로 바꾼다. 알 수 없는 값·null은 null(= 아직 안 고름) */
export function normalizeSport(v: unknown): Sport | null {
  return typeof v === "string" && (SPORTS as readonly string[]).includes(v) ? (v as Sport) : null;
}

/** 화면 동작을 정할 때 쓰는 종목 — 비어 있거나 알 수 없으면 축구 */
export function effectiveSport(v: unknown): Sport {
  return normalizeSport(v) ?? "soccer";
}

/** 종목 선택 화면의 선택지. 농구는 준비 중이라 고를 수 없다 */
export const SPORT_OPTIONS: { value: Sport | "basketball"; label: string; description: string; available: boolean }[] = [
  { value: "soccer", label: "축구 · 풋살", description: "포메이션, 포지션 배정, 전술판, 내전", available: true },
  { value: "baseball", label: "야구", description: "타순과 수비 포지션 라인업", available: true },
  { value: "basketball", label: "농구", description: "준비 중이에요", available: false },
];

/** 야구 팀에서 숨기는 메뉴 경로 — 축구·풋살 전용 기능 */
export const SOCCER_ONLY_PATHS: string[] = [
  "/formations",
  "/assign",
  "/tactics",
  "/tactics/shared",
  "/scrimmage",
  "/stats",
  "/feedback",
];
