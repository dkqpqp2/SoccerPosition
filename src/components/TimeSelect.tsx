"use client";

import PickerSelect from "@/components/PickerSelect";

interface Props {
  value: string; // "HH:MM"
  onChange: (val: string) => void;
  placeholder?: string;
}

export default function TimeSelect({ value, onChange, placeholder = "시간 선택" }: Props) {
  const [hour, minute] = value ? value.split(":") : ["", ""];

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutes = ["00", "10", "20", "30", "40", "50"];

  function handleHour(h: string) {
    onChange(`${h}:${minute || "00"}`);
  }
  function handleMinute(m: string) {
    onChange(`${hour || "00"}:${m}`);
  }

  const hourOptions = hours.map(h => ({ value: h, label: `${h}시` }));
  const minuteOptions = minutes.map(m => ({ value: m, label: `${m}분` }));

  return (
    <div className="flex gap-2 items-center" aria-label={placeholder}>
      <PickerSelect className="flex-1 min-w-0" title="시 선택" placeholder="시" value={hour} options={hourOptions} onChange={handleHour} />
      <span className="text-gray-500 font-bold shrink-0">:</span>
      <PickerSelect className="flex-1 min-w-0" title="분 선택" placeholder="분" value={minute} options={minuteOptions} onChange={handleMinute} />
    </div>
  );
}
