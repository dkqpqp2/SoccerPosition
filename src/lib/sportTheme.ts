// 종목별 테마: 야구 팀은 파란 계열. <html data-sport="baseball">이면 globals.css가 강조색 변수를 덮어쓴다.
// 축구(또는 아직 모름)는 속성을 없애서 기존 초록 그대로.
import type { Sport } from "./sports";

const KEY = "spm.sport";

export function applySportTheme(sport: Sport | null): void {
  if (typeof document === "undefined") return;
  if (sport === "baseball") document.documentElement.dataset.sport = "baseball";
  else delete document.documentElement.dataset.sport;
  try { localStorage.setItem(KEY, sport ?? ""); } catch { /* 저장 못 해도 화면엔 영향 없음 */ }
}

/** 마지막으로 쓴 종목(서버 응답 전에 문구를 맞추는 용도). 모르면 null */
export function savedSport(): Sport | null {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(KEY) === "baseball" ? "baseball" : null; } catch { return null; }
}

/** 종목을 서버에서 받기 전 첫 화면이 초록으로 번쩍이지 않도록, 마지막으로 쓴 종목을 먼저 적용한다 */
export function restoreSportTheme(): void {
  if (typeof document === "undefined") return;
  let saved = "";
  try { saved = localStorage.getItem(KEY) ?? ""; } catch { /* 무시 */ }
  if (saved === "baseball") document.documentElement.dataset.sport = "baseball";
}
