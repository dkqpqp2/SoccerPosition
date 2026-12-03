// 입금 내역 사진 확인에서 "회비로 처리 / 기타 수입으로 기록 / 처리 안 함"을 고른 뒤 쓰는 순수 함수들.

/** 입금 한 줄(또는 한 사람)을 어떻게 할지 */
export type PhotoAction = "dues" | "income" | "skip";

/** 사진으로 기록할 때 고를 수 있는 기타 수입 종류 */
export const PHOTO_INCOME_CATEGORIES = ["유니폼비", "경기비", "환불", "찬조금", "벌금", "기타"] as const;
export type PhotoIncomeCategory = (typeof PHOTO_INCOME_CATEGORIES)[number];

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * 사진에는 월·일만 있어서 연도를 추정한다 — 선택한 달과 6개월 넘게 차이 나면 인접한 해로 본다
 * (예: 1월 화면에서 읽은 12월 입금은 작년). 일을 못 읽으면 그 달 1일.
 * @param month 화면에서 고른 달 "YYYY-MM"
 */
export function depositDate(d: { month: number | null; day: number | null }, month: string): string {
  const [sy, sm] = month.split("-").map(Number);
  const m = d.month ?? sm;
  let y = sy;
  if (m - sm > 6) y = sy - 1;
  else if (sm - m > 6) y = sy + 1;
  const day = Math.min(Math.max(d.day ?? 1, 1), daysInMonth(y, m));
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** 제목을 따로 안 적었을 때 쓰는 기본 제목 — 입금자 이름이 들어가서 같은 날 같은 금액이라도 사람이 다르면 달라진다 */
export function defaultIncomeTitle(depositorNames: string[], category: string): string {
  const names = [...new Set(depositorNames.map(n => n.trim()).filter(Boolean))].join(", ");
  return names ? `${names} ${category}` : category;
}
