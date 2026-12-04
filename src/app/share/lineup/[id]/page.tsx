"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import InstallPrompt from "@/components/InstallPrompt";
import LineupView, { type LineupData } from "@/components/lineup/LineupView";
import { applySportTheme } from "@/lib/sportTheme";

interface SharedLineup extends LineupData {
  matches: { match_date: string; title: string | null } | null;
  names: Record<string, string>;
}

// "2026-06-07" → 로컬 날짜로 표시 (UTC로 읽혀 하루 밀리는 것 방지)
function fmtDate(s: string): string {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
}

export default function ShareLineupPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<SharedLineup | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => { applySportTheme("baseball"); }, []); // 야구 라인업은 항상 파란 테마

  useEffect(() => {
    fetch(`/api/share/lineup/${id}`)
      .then(async res => {
        if (!res.ok) { setState("missing"); return; }
        setData(await res.json());
        setState("ok");
      })
      .catch(() => setState("missing"));
  }, [id]);

  if (state === "loading") return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (state === "missing" || !data) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="text-center">
        <p className="text-4xl mb-3 opacity-40">⚾</p>
        <p className="text-lg font-bold text-white">공유된 라인업을 찾을 수 없어요</p>
        <p className="text-sm text-gray-500 mt-2">링크가 만료됐거나 잘못된 주소예요</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-950">
      <div className="max-w-xl mx-auto px-3 py-8 space-y-5">
        <div className="text-center">
          <p className="text-3xl mb-1">⚾</p>
          <h1 className="text-xl font-bold text-white">{data.name}</h1>
          {data.matches && (
            <p className="text-gray-400 text-sm mt-1">
              {fmtDate(data.matches.match_date)}{data.matches.title && ` · ${data.matches.title}`}
            </p>
          )}
        </div>

        <LineupView lineup={data} nameOf={mid => data.names[mid] ?? "(나간 팀원)"} />

        <InstallPrompt message="앱에서 더 편하게 볼 수 있어요" />
      </div>
    </div>
  );
}
