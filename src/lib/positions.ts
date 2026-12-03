import type { Sport } from "./sports";

export interface Position {
  value: string;
  label: string; // 표시용 (GK)
  description: string; // 한글 설명 (골키퍼)
}

export const POSITIONS: Position[] = [
  // 골키퍼
  { value: "GK", label: "GK", description: "골키퍼" },

  // 수비
  { value: "CB", label: "CB", description: "센터백" },
  { value: "LB", label: "LB", description: "레프트백" },
  { value: "RB", label: "RB", description: "라이트백" },
  { value: "LWB", label: "LWB", description: "레프트 윙백" },
  { value: "RWB", label: "RWB", description: "라이트 윙백" },

  // 미드필더
  { value: "CDM", label: "CDM", description: "수비형 미드필더 (센터)" },
  { value: "DM", label: "DM", description: "수비형 미드필더" },
  { value: "CM", label: "CM", description: "센터 미드필더" },
  { value: "LM", label: "LM", description: "레프트 미드필더" },
  { value: "RM", label: "RM", description: "라이트 미드필더" },
  { value: "CAM", label: "CAM", description: "공격형 미드필더 (센터)" },
  { value: "AM", label: "AM", description: "공격형 미드필더" },

  // 공격
  { value: "LW", label: "LW", description: "레프트 윙어" },
  { value: "RW", label: "RW", description: "라이트 윙어" },
  { value: "LF", label: "LF", description: "레프트 포워드" },
  { value: "RF", label: "RF", description: "라이트 포워드" },
  { value: "SS", label: "SS", description: "세컨드 스트라이커" },
  { value: "CF", label: "CF", description: "센터 포워드" },
  { value: "ST", label: "ST", description: "스트라이커" },
];

export const POSITION_GROUPS = [
  { label: "골키퍼", values: ["GK"] },
  { label: "수비", values: ["CB", "LB", "RB", "LWB", "RWB"] },
  { label: "미드필더", values: ["CDM", "DM", "CM", "LM", "RM", "CAM", "AM"] },
  { label: "공격", values: ["LW", "RW", "LF", "RF", "SS", "CF", "ST"] },
];

export const POSITION_MAP = Object.fromEntries(POSITIONS.map(p => [p.value, p]));

// ── 야구 ──
export const BASEBALL_POSITIONS: Position[] = [
  { value: "P", label: "P", description: "투수" },
  { value: "C", label: "C", description: "포수" },
  { value: "1B", label: "1B", description: "1루수" },
  { value: "2B", label: "2B", description: "2루수" },
  { value: "3B", label: "3B", description: "3루수" },
  { value: "SS", label: "SS", description: "유격수" },
  { value: "LF", label: "LF", description: "좌익수" },
  { value: "CF", label: "CF", description: "중견수" },
  { value: "RF", label: "RF", description: "우익수" },
  { value: "DH", label: "DH", description: "지명타자" },
];

export const BASEBALL_POSITION_GROUPS = [
  { label: "투수·포수", values: ["P", "C"] },
  { label: "내야", values: ["1B", "2B", "3B", "SS"] },
  { label: "외야", values: ["LF", "CF", "RF"] },
  { label: "지명타자", values: ["DH"] },
];

export const BASEBALL_POSITION_MAP = Object.fromEntries(BASEBALL_POSITIONS.map(p => [p.value, p]));

// ── 종목별 선택 (축구는 위의 기존 값을 그대로 돌려준다) ──
export function positionsFor(sport: Sport): Position[] {
  return sport === "baseball" ? BASEBALL_POSITIONS : POSITIONS;
}

export function positionGroupsFor(sport: Sport): { label: string; values: string[] }[] {
  return sport === "baseball" ? BASEBALL_POSITION_GROUPS : POSITION_GROUPS;
}

export function positionMapFor(sport: Sport): Record<string, Position> {
  return sport === "baseball" ? BASEBALL_POSITION_MAP : POSITION_MAP;
}
