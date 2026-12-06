"use client";

import { useEffect } from "react";

// 앱(또는 브라우저 탭)을 새로 켠 첫 화면에서 한 번만, 시작 팀이 정해져 있으면 그 팀으로 되돌린다.
// sessionStorage는 앱을 완전히 닫았다 켜면 비워지고 잠깐 백그라운드로 갔다 오면 남아 있어서 "새로 켤 때마다"에 맞는다.
const KEY = "spm.startTeamApplied";
let inFlight = false; // 화면이 겹쳐 마운트돼도 요청은 한 번만

export default function StartTeamApplier() {
  useEffect(() => {
    let done = false;
    try { done = sessionStorage.getItem(KEY) === "1"; } catch { /* 저장소를 못 쓰면 매번 확인 */ }
    if (done || inFlight) return;
    inFlight = true;
    fetch("/api/team/start", { method: "POST" })
      .then(r => (r.ok ? r.json() : null))
      .then((d: { changed?: boolean } | null) => {
        if (!d) return; // 로그인 전이거나 실패 — 다음 화면에서 다시 시도
        try { sessionStorage.setItem(KEY, "1"); } catch { /* 무시 */ }
        // 이미 이전 팀 데이터로 그려졌으니 새로 불러온다 (플래그를 먼저 저장해서 반복되지 않는다)
        if (d.changed) window.location.reload();
      })
      .catch(() => {})
      .finally(() => { inFlight = false; });
  }, []);
  return null;
}
