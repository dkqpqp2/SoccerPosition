"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { SPORT_OPTIONS, type Sport } from "@/lib/sports";
import { useNativeApp } from "@/lib/useNativeApp";
import InstallPrompt from "@/components/InstallPrompt";

/**
 * 종목 고르기. 새 팀의 팀장이 처음 들어왔을 때(전체 화면)와 팀 설정에서 바꿀 때(`onCancel`이 있으면 닫기 버튼) 같이 쓴다.
 * 농구는 준비 중이라 고를 수 없다.
 */
export default function SportPicker({
  current,
  onSelect,
  onCancel,
  title = "어떤 종목 팀인가요?",
  description,
  confirmLabel = "이 종목으로 시작하기",
  extra,
}: {
  current: Sport | null;
  onSelect: (sport: Sport) => Promise<string | null>; // 실패하면 오류 문구를 돌려준다
  onCancel?: () => void;
  title?: string;
  description?: string; // 비우면 기본 안내 문구
  confirmLabel?: string;
  extra?: ReactNode; // 종목 목록 위에 끼워 넣을 내용(새 팀 만들기의 팀 이름 입력 등)
}) {
  const [picked, setPicked] = useState<Sport | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ready, native } = useNativeApp();
  // 야구는 앱에서만 시작할 수 있다 — 웹에서 고르면 시작 대신 설치 안내를 보여준다
  const webBlocked = picked === "baseball" && ready && !native;

  async function confirm() {
    if (!picked || busy || webBlocked) return;
    setBusy(true);
    setError("");
    const err = await onSelect(picked);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <div className="fixed inset-0 z-[80] bg-gray-950/95 flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-label="종목 선택">
      <div className="w-full max-w-md">
        <h1 className="text-xl font-black text-white text-center">{title}</h1>
        <p className="text-sm text-gray-500 text-center mt-1.5">
          {description ?? `종목에 맞는 메뉴와 포지션이 보여요.${onCancel ? " 바꿔도 기존 기록은 지워지지 않아요." : " 팀원이 생기기 전까지는 바꿀 수 있어요."}`}
        </p>

        {extra && <div className="mt-5">{extra}</div>}

        <div className="mt-6 space-y-2.5">
          {SPORT_OPTIONS.map(o => {
            const active = o.available && picked === o.value;
            return (
              <button
                key={o.value}
                type="button"
                disabled={!o.available}
                onClick={() => o.available && setPicked(o.value as Sport)}
                className={`w-full flex items-center gap-3 text-left rounded-xl border px-4 py-3.5 transition-colors ${
                  active ? "bg-emerald-500/15 border-emerald-500/50"
                    : o.available ? "bg-gray-900 border-white/10 hover:border-white/25"
                    : "bg-gray-900/40 border-white/5 opacity-50 cursor-not-allowed"
                }`}
              >
                <div className="flex-1 min-w-0">
                  <p className={`font-bold ${active ? "text-emerald-300" : "text-white"}`}>
                    {o.label}{!o.available && <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/10 text-gray-400">준비 중</span>}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">{o.description}</p>
                </div>
                {active && <Check size={18} className="text-emerald-400 shrink-0" />}
              </button>
            );
          })}
        </div>

        {webBlocked && <div className="mt-4"><InstallPrompt message="야구는 앱에서만 쓸 수 있어요" /></div>}

        {error && <p className="text-xs text-red-400 mt-3 text-center">{error}</p>}

        <div className="flex gap-2 mt-5">
          {onCancel && (
            <button type="button" onClick={onCancel} className="px-5 py-3 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium">취소</button>
          )}
          <button
            type="button"
            onClick={confirm}
            disabled={!picked || busy || webBlocked}
            className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black text-sm font-bold"
          >
            {busy ? "저장 중…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
