"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

export type AppPlatform = "ios" | "android" | "web";

/**
 * 지금 화면이 앱(아이폰·안드로이드 껍데기) 안인지 일반 브라우저인지.
 * 서버 렌더링 때는 알 수 없어서 첫 렌더 직후에 채워진다 — 그전에는 `ready:false`.
 */
export function useNativeApp(): { ready: boolean; platform: AppPlatform; native: boolean } {
  const [state, setState] = useState<{ ready: boolean; platform: AppPlatform }>({ ready: false, platform: "web" });
  useEffect(() => {
    const p = Capacitor.getPlatform();
    setState({ ready: true, platform: p === "ios" || p === "android" ? p : "web" });
  }, []);
  return { ...state, native: state.platform !== "web" };
}
