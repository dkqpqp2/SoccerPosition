// 앱 설치 안내용 스토어 주소. 앱 안에서는 쓰지 않는다(아이폰 앱 안에서 다른 스토어를 언급하면 앱스토어 심사 규정에 어긋남).

export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.soccerpositionmanagement.app&referrer=utm_source%3Dspm_web%26utm_medium%3Dapp_only_feature";

export const APP_STORE_URL = "https://apps.apple.com/kr/app/id6836160382";

export type StoreTarget = "ios" | "android";

/** 브라우저의 userAgent로 어느 스토어 버튼을 보여줄지 정한다 — 아이폰·아이패드는 App Store, 안드로이드는 Play, 그 외(데스크톱 등)는 둘 다 */
export function storeTargets(userAgent: string): StoreTarget[] {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return ["ios"];
  if (/Android/i.test(userAgent)) return ["android"];
  return ["ios", "android"];
}
