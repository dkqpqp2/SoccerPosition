// 회비 금액 계산: 개인 회비 > 포지션 우대 > 기본 회비
// 포지션 우대 = 힘든 포지션(야구 포수, 축구 골키퍼 등)의 회비를 깎아 주거나 면제(0원)하는 팀 설정.
// dues_settings.position_discount_positions(포지션 목록) + position_discount_amount(그 포지션의 회비, 0 = 면제)

export interface PositionDiscount {
  positions: string[];
  amount: number;
}

type SettingsRow = { position_discount_positions?: unknown; position_discount_amount?: unknown } | null | undefined;

/** DB 행에서 포지션 우대 설정을 읽는다. 꺼져 있거나(포지션 없음·금액 없음) 컬럼이 아직 없으면 null */
export function parsePositionDiscount(row: SettingsRow): PositionDiscount | null {
  if (!row) return null;
  const positions = Array.isArray(row.position_discount_positions)
    ? row.position_discount_positions.filter((p): p is string => typeof p === "string" && p !== "")
    : [];
  const amount = row.position_discount_amount;
  if (positions.length === 0 || typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return null;
  return { positions, amount };
}

export type AmountSource = "custom" | "position" | "default";

/** 이 팀원이 낼 금액. 개인 회비를 따로 정했으면 그게 우선, 아니면 1·2지망 포지션이 우대 대상일 때 우대 금액, 아니면 기본 회비 */
export function resolveDuesAmount(p: {
  defaultAmount: number;
  customAmount?: number | null;
  position1?: string | null;
  position2?: string | null;
  discount: PositionDiscount | null;
}): { amount: number; source: AmountSource } {
  if (p.customAmount !== null && p.customAmount !== undefined) return { amount: p.customAmount, source: "custom" };
  const d = p.discount;
  if (d && ((p.position1 && d.positions.includes(p.position1)) || (p.position2 && d.positions.includes(p.position2)))) {
    return { amount: d.amount, source: "position" };
  }
  return { amount: p.defaultAmount, source: "default" };
}
