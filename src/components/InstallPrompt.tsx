"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useNativeApp } from "@/lib/useNativeApp";
import { APP_STORE_URL, PLAY_STORE_URL, storeTargets, type StoreTarget } from "@/lib/storeLinks";

/** "앱에서 쓰세요" 안내와 스토어 버튼. 앱 안에서는 아무것도 그리지 않는다. bare면 카드·문구 없이 버튼만 */
export default function InstallPrompt({ message, bare = false }: { message: string; bare?: boolean }) {
  const { ready, native } = useNativeApp();
  const [targets, setTargets] = useState<StoreTarget[]>(["ios", "android"]);
  useEffect(() => { setTargets(storeTargets(navigator.userAgent)); }, []);

  if (!ready || native) return null;

  const buttons = (
    <div className={`${bare ? "" : "mt-2.5 "}flex flex-wrap justify-center gap-2`}>
      {targets.includes("ios") && (
        <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-bold text-white">
          <Download size={13} aria-hidden="true" /> App Store에서 받기
        </a>
      )}
      {targets.includes("android") && (
        <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-bold text-white">
          <Download size={13} aria-hidden="true" /> Google Play에서 받기
        </a>
      )}
    </div>
  );
  if (bare) return buttons;

  return (
    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-center">
      <p className="text-sm font-bold text-emerald-300">{message}</p>
      {buttons}
    </div>
  );
}
