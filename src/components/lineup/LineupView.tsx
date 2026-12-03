import { BASEBALL_POSITION_MAP } from "@/lib/positions";

// 라인업을 보여주는 화면(읽기 전용): 타순 표 + 야구장(다이아몬드) 미리보기
// 라인업 화면과 공유 페이지가 함께 쓴다 — 서버/클라이언트 어디서든 그려지도록 훅을 쓰지 않는다.

export type LineupData = {
  name: string;
  use_dh: boolean;
  batting_order: { member_id: string; position: string }[];
  pitcher_member_id: string | null;
  bench: string[];
};

// 다이아몬드 위 포지션 좌표 (viewBox 300x270, 홈플레이트가 아래)
const SPOTS: Record<string, { x: number; y: number }> = {
  P: { x: 150, y: 168 },
  C: { x: 150, y: 244 },
  "1B": { x: 224, y: 176 },
  "2B": { x: 190, y: 120 },
  SS: { x: 110, y: 120 },
  "3B": { x: 76, y: 176 },
  LF: { x: 52, y: 62 },
  CF: { x: 150, y: 36 },
  RF: { x: 248, y: 62 },
};

function shortName(name: string): string {
  return name.length > 4 ? name.slice(0, 4) : name;
}

export function LineupDiamond({ lineup, nameOf }: { lineup: LineupData; nameOf: (memberId: string) => string }) {
  // 포지션 → { 선수 이름, 타순 }
  const at: Record<string, { name: string; order: number | null }> = {};
  lineup.batting_order.forEach((e, i) => { at[e.position] = { name: nameOf(e.member_id), order: i + 1 }; });
  if (lineup.use_dh && lineup.pitcher_member_id) at.P = { name: nameOf(lineup.pitcher_member_id), order: null };

  return (
    <svg viewBox="0 0 300 270" className="w-full max-w-sm mx-auto" role="img" aria-label={`${lineup.name} 수비 배치`}>
      <path d="M150 250 L292 96 A 175 175 0 0 0 8 96 Z" fill="#14532d" fillOpacity="0.35" stroke="#16a34a" strokeOpacity="0.5" />
      <path d="M150 232 L214 168 L150 104 L86 168 Z" fill="#78350f" fillOpacity="0.35" stroke="#d6d3d1" strokeOpacity="0.4" />
      {lineup.use_dh && (() => {
        // 지명타자는 수비 자리가 없어서 왼쪽 아래에 따로 보여준다
        const p = at.DH;
        return (
          <g>
            <rect x={6} y={229} width="60" height="30" rx="8" fill={p ? "#78350f" : "#1f2937"} stroke={p ? "#f59e0b" : "#4b5563"} strokeWidth="1" />
            <text x={36} y={241} textAnchor="middle" fontSize="8" fill={p ? "#fcd34d" : "#9ca3af"} fontWeight="700">지명타자</text>
            <text x={36} y={253} textAnchor="middle" fontSize="10" fill="#ffffff" fontWeight="700">{p ? shortName(p.name) : "-"}</text>
            {p?.order != null && (
              <g>
                <circle cx={8} cy={231} r="8" fill="#f59e0b" />
                <text x={8} y={234.5} textAnchor="middle" fontSize="9" fill="#111827" fontWeight="800">{p.order}</text>
              </g>
            )}
          </g>
        );
      })()}
      {Object.entries(SPOTS).map(([pos, { x, y }]) => {
        const p = at[pos];
        return (
          <g key={pos}>
            <rect x={x - 30} y={y - 15} width="60" height="30" rx="8"
              fill={p ? "#065f46" : "#1f2937"} stroke={p ? "#34d399" : "#4b5563"} strokeWidth="1" />
            <text x={x} y={y - 3} textAnchor="middle" fontSize="8" fill={p ? "#6ee7b7" : "#9ca3af"} fontWeight="700">
              {BASEBALL_POSITION_MAP[pos].description}
            </text>
            <text x={x} y={y + 9} textAnchor="middle" fontSize="10" fill="#ffffff" fontWeight="700">
              {p ? shortName(p.name) : "-"}
            </text>
            {p?.order != null && (
              <g>
                <circle cx={x - 28} cy={y - 14} r="8" fill="#f59e0b" />
                <text x={x - 28} y={y - 10.5} textAnchor="middle" fontSize="9" fill="#111827" fontWeight="800">{p.order}</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function LineupView({ lineup, nameOf }: { lineup: LineupData; nameOf: (memberId: string) => string }) {
  const dh = lineup.use_dh;
  return (
    <div className="space-y-4">
      <LineupDiamond lineup={lineup} nameOf={nameOf} />

      <div className="bg-gray-900 border border-white/5 rounded-xl overflow-hidden">
        <p className="px-4 py-2 text-xs font-bold text-gray-500 border-b border-white/5">타순 {dh ? "· 지명타자 사용" : ""}</p>
        <ol>
          {lineup.batting_order.map((e, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5 border-b border-white/5 last:border-b-0">
              <span className="w-6 h-6 rounded-full bg-amber-500 text-black text-xs font-extrabold flex items-center justify-center shrink-0">{i + 1}</span>
              <span className="text-sm font-semibold text-white flex-1 truncate">{nameOf(e.member_id)}</span>
              <span className="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full shrink-0">
                {e.position} · {BASEBALL_POSITION_MAP[e.position]?.description ?? e.position}
              </span>
            </li>
          ))}
          {dh && lineup.pitcher_member_id && (
            <li className="flex items-center gap-3 px-4 py-2.5 bg-white/[0.02]">
              <span className="w-6 h-6 rounded-full bg-gray-700 text-gray-300 text-[10px] font-bold flex items-center justify-center shrink-0">투</span>
              <span className="text-sm font-semibold text-white flex-1 truncate">{nameOf(lineup.pitcher_member_id)}</span>
              <span className="text-xs bg-sky-500/15 text-sky-400 border border-sky-500/20 px-2 py-0.5 rounded-full shrink-0">P · 투수 (타순 밖)</span>
            </li>
          )}
        </ol>
      </div>

      {lineup.bench.length > 0 && (
        <div className="bg-gray-900 border border-white/5 rounded-xl px-4 py-3">
          <p className="text-xs font-bold text-gray-500 mb-2">후보</p>
          <div className="flex flex-wrap gap-1.5">
            {lineup.bench.map(id => (
              <span key={id} className="text-xs bg-white/5 border border-white/10 text-gray-300 px-2.5 py-1 rounded-full">{nameOf(id)}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
