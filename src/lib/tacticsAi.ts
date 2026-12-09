// 전술판 AI 기능(AI 추천·AI 다듬기)이 같이 쓰는 호출 제한 설정.
// 비용 폭주를 막으려고 팀당 하루 호출 횟수를 같이 센다(두 기능 합쳐서 DAILY_LIMIT회).

// 하루 호출 제한 없이 쓸 수 있는 팀 (운영팀 본인 — 비용 폭주 방지 제한에서 제외)
export const UNLIMITED_TEAM_ID = "0216d6ae-fcd1-4c2a-b439-4e2aad003e47";
export const DAILY_LIMIT = 10;

export function kstDateString(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}
