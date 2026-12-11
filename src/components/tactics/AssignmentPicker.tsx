"use client";

import { useMemo, useState } from "react";
import PickerSelect from "@/components/PickerSelect";
import { groupAssignmentsByMatch, type GroupableAssignment } from "@/lib/assignmentImport";

/**
 * 포지션 배정을 "경기(날짜) → 쿼터" 두 단계 드롭다운으로 고른다.
 * 전술판 만들기 창과 전술판 안의 "불러오기"가 같이 쓴다.
 */
export default function AssignmentPicker<T extends GroupableAssignment & { formation_name: string }>({
  items,
  onPick,
  busy = false,
  actionLabel,
}: {
  items: T[];
  onPick: (item: T) => void;
  busy?: boolean;
  actionLabel: string;
}) {
  const groups = useMemo(() => groupAssignmentsByMatch(items), [items]);
  const [groupKey, setGroupKey] = useState("");
  const [itemId, setItemId] = useState("");

  if (groups.length === 0) return <p className="text-sm text-gray-600 text-center py-8">불러올 포지션 배정이 없어요</p>;

  // 고른 게 없거나 목록에서 사라졌으면 맨 앞(가까운 경기, 1쿼터)으로
  const group = groups.find(g => g.key === groupKey) ?? groups[0];
  const item = group.items.find(x => x.id === itemId) ?? group.items[0];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-[11px] text-gray-500">경기</span>
        <PickerSelect
          value={group.key}
          onChange={v => { setGroupKey(v); setItemId(""); }}
          options={groups.map(g => ({ value: g.key, label: g.label, sub: `${g.items.length}개` }))}
          title="경기 선택"
          placeholder="경기 선택"
        />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[11px] text-gray-500">쿼터 (배정)</span>
        <PickerSelect
          value={item.id}
          onChange={setItemId}
          options={group.items.map(x => ({ value: x.id, label: x.session_name, sub: x.formation_name }))}
          title="쿼터 선택"
          placeholder="쿼터 선택"
        />
      </div>
      <button
        onClick={() => onPick(item)}
        disabled={busy}
        className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black py-3 rounded-xl font-bold transition-colors"
      >
        {busy ? "처리 중..." : actionLabel}
      </button>
    </div>
  );
}
