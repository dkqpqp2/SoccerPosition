"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Check, X, ChevronDown } from "lucide-react";

// 라인업 편집용 선택 창. 브라우저 기본 <select>는 안드로이드 앱에서 앱 디자인과 무관한 흰색 시스템 창으로 떠서,
// 앱 디자인(다크)에 맞는 아래에서 올라오는 시트로 대신한다.

export type PickerOption = {
  value: string;
  label: string;
  sub?: string; // 라벨 옆 보조 설명(예: 포지션 한글 이름)
  disabled?: boolean;
  note?: string; // 비활성인 이유(예: "3번 타자")
};

/** 시트를 여는 버튼. 고른 값이 있으면 값, 없으면 안내 문구를 보여준다 */
export function PickerButton({ label, value, placeholder, onClick, className = "", ariaLabel }: {
  label?: string; // 고른 값의 표시 이름
  value: string;
  placeholder: string;
  onClick: () => void;
  className?: string;
  ariaLabel: string;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} aria-haspopup="dialog"
      className={`flex items-center justify-between gap-1 min-h-[44px] bg-gray-800 border border-white/10 hover:border-white/20 rounded-lg px-3 text-left text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${className}`}>
      <span className={`truncate ${value ? "text-white font-medium" : "text-gray-500"}`}>{value ? label : placeholder}</span>
      <ChevronDown size={14} className="text-gray-500 shrink-0" aria-hidden="true" />
    </button>
  );
}

export default function PickerSheet({ title, options, value, onSelect, onClose, clearLabel }: {
  title: string;
  options: PickerOption[];
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
  clearLabel?: string; // 있으면 맨 위에 "선택 안 함" 항목을 둔다
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pick = (v: string) => { onSelect(v); onClose(); };

  // body로 띄운다 — 다른 모달(변형·스크롤 영역) 안에서 열어도 잘리지 않게
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-black/70 cursor-default" />
      <div className="relative w-full max-w-md max-h-[75vh] flex flex-col bg-gray-900 border border-white/10 rounded-t-2xl sm:rounded-2xl pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/5 shrink-0">
          <h2 className="text-base font-black text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="w-9 h-9 flex items-center justify-center text-gray-500 hover:text-white"><X size={18} /></button>
        </div>
        <ul className="overflow-y-auto overscroll-contain py-1">
          {clearLabel && (
            <li>
              <button type="button" onClick={() => pick("")}
                className="w-full min-h-[48px] flex items-center px-5 text-sm text-gray-400 hover:bg-white/5 border-b border-white/5">
                {clearLabel}
                {value === "" && <Check size={16} className="ml-auto text-emerald-400" />}
              </button>
            </li>
          )}
          {options.map(o => {
            const on = o.value === value;
            return (
              <li key={o.value}>
                <button type="button" disabled={o.disabled} onClick={() => pick(o.value)} aria-pressed={on}
                  className={`w-full min-h-[48px] flex items-center gap-3 px-5 text-left text-sm transition-colors ${
                    on ? "bg-emerald-500/15 text-emerald-300 font-bold"
                      : o.disabled ? "text-gray-600 cursor-not-allowed"
                      : "text-white hover:bg-white/5 active:bg-white/10"}`}>
                  <span className="font-semibold">{o.label}</span>
                  {o.sub && <span className={`text-xs ${on ? "text-emerald-400/80" : "text-gray-500"}`}>{o.sub}</span>}
                  {o.note && <span className="ml-auto text-[11px] text-gray-600">{o.note}</span>}
                  {on && <Check size={16} className="ml-auto text-emerald-400 shrink-0" />}
                </button>
              </li>
            );
          })}
          {options.length === 0 && <li className="px-5 py-6 text-sm text-gray-500 text-center">고를 수 있는 항목이 없어요</li>}
        </ul>
      </div>
    </div>,
    document.body
  );
}
