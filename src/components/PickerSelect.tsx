"use client";

import { useState } from "react";
import PickerSheet, { PickerButton, type PickerOption } from "@/components/lineup/PickerSheet";

// <select> 대신 쓰는 선택 컴포넌트. 브라우저 기본 <select>는 안드로이드 앱에서 앱 디자인과 무관한 흰색 시스템 창으로 떠서,
// 앱 디자인(다크)에 맞는 아래에서 올라오는 시트로 보여준다. value는 항상 문자열이고, 선택 안 함은 "".

export type { PickerOption };

export default function PickerSelect({ value, onChange, options, title, placeholder, ariaLabel, clearLabel, className = "", disabled }: {
  value: string;
  onChange: (value: string) => void;
  options: PickerOption[];
  title: string; // 시트 제목
  placeholder: string; // 고른 게 없을 때 버튼에 보이는 문구
  ariaLabel?: string; // 기본은 title
  clearLabel?: string; // 있으면 시트 맨 위에 "선택 안 함" 항목을 둔다
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = options.find(o => o.value === value)?.label;
  return (
    <>
      <PickerButton
        ariaLabel={ariaLabel ?? title}
        value={value}
        label={label ?? value}
        placeholder={placeholder}
        onClick={() => { if (!disabled) setOpen(true); }}
        className={`${className} ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      />
      {open && (
        <PickerSheet title={title} options={options} value={value} clearLabel={clearLabel}
          onSelect={onChange} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
