"use client";

import { Loader2, Wand2, X } from "lucide-react";

/** 전술판 제목 입력칸 + AI 제목 제안. 제안을 누르면 제목 칸에 들어가고 계속 고칠 수 있다. */
export default function TitleField({
  title,
  onChange,
  onSuggest,
  suggesting,
  suggestions,
  error,
  onPick,
  onCloseSuggestions,
}: {
  title: string;
  onChange: (v: string) => void;
  onSuggest: () => void;
  suggesting: boolean;
  suggestions: string[] | null;
  error: string;
  onPick: (t: string) => void;
  onCloseSuggestions: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          value={title}
          onChange={e => onChange(e.target.value)}
          className="min-w-0 flex-1 bg-gray-800 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button
          onClick={onSuggest}
          disabled={suggesting}
          className="flex items-center gap-1 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black px-3 py-2.5 rounded-xl transition-colors shrink-0"
        >
          {suggesting ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
          AI 제목
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
      {suggestions && suggestions.length > 0 && (
        <div className="bg-gray-800/80 border border-emerald-500/30 rounded-xl p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-emerald-400">AI 제안 · 누르면 제목 칸에 들어가요 (고쳐 써도 돼요)</p>
            <button onClick={onCloseSuggestions} className="text-gray-500 hover:text-white shrink-0" aria-label="제안 닫기"><X size={14} /></button>
          </div>
          {suggestions.map(t => (
            <button
              key={t}
              onClick={() => onPick(t)}
              className="w-full text-left text-sm font-bold text-white bg-gray-900 hover:bg-gray-900/70 border border-white/5 rounded-lg px-3 py-2 transition-colors"
            >
              {t}
            </button>
          ))}
          <button
            onClick={onSuggest}
            disabled={suggesting}
            className="text-[11px] text-gray-400 hover:text-white disabled:opacity-40 transition-colors"
          >
            다른 제안 보기
          </button>
        </div>
      )}
    </div>
  );
}
