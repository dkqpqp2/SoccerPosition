"use client";

import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { SPORT_OPTIONS, normalizeSport, type Sport } from "@/lib/sports";

interface TeamItem { id: string; name: string; role: string; sport: Sport | null; is_active: boolean }
interface SourceMember { id: string; name: string; jersey_number: number | null; already_in_team: boolean }
interface Result { added: number; skipped: { name: string; reason: string }[]; jersey_cleared: { name: string; jersey_number: number }[] }

const canManageRole = (r: string) => r === "owner" || r === "manager" || r === "coach" || r === "president";
const sportLabel = (s: Sport | null) => SPORT_OPTIONS.find(o => o.value === s)?.label ?? "";

/**
 * 다른 내 팀에서 팀원을 "한 번 복사"해 오는 창. 가져온 뒤에는 두 팀이 따로 움직인다.
 * `closeIfNoSource`: 새 팀을 만든 직후처럼 "있으면 권하고, 없으면 조용히 닫는" 때 쓴다.
 */
export default function ImportMembersDialog({ onClose, onDone, closeIfNoSource = false }: {
  onClose: () => void;
  onDone: () => void; // 가져오기가 끝났을 때(팀원 목록 새로고침용)
  closeIfNoSource?: boolean;
}) {
  const [sources, setSources] = useState<TeamItem[] | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [members, setMembers] = useState<SourceMember[] | null>(null);
  const [sameSport, setSameSport] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  // 가져올 수 있는 팀: 내가 관리자급이고 지금 보는 팀이 아닌 팀
  useEffect(() => {
    fetch("/api/team/list").then(r => (r.ok ? r.json() : [])).then((list: (TeamItem & { sport?: unknown })[]) => {
      const others = list
        .filter(t => canManageRole(t.role) && !t.is_active)
        .map(t => ({ ...t, sport: normalizeSport(t.sport) }));
      if (others.length === 0 && closeIfNoSource) { onClose(); return; }
      setSources(others);
      if (others.length === 1) setSourceId(others[0].id);
    }).catch(() => setSources([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!sourceId) { setMembers(null); return; }
    let alive = true;
    setMembers(null); setError("");
    fetch(`/api/team/import-members?source_team_id=${sourceId}`).then(async res => {
      const data = await res.json().catch(() => ({}));
      if (!alive) return;
      if (!res.ok) { setError(typeof data?.error === "string" ? data.error : "팀원 목록을 불러오지 못했어요."); setMembers([]); return; }
      setSameSport(!!data.same_sport);
      setMembers(data.members);
      setChecked(new Set((data.members as SourceMember[]).filter(m => !m.already_in_team).map(m => m.id)));
    }).catch(() => { if (alive) { setError("팀원 목록을 불러오지 못했어요."); setMembers([]); } });
    return () => { alive = false; };
  }, [sourceId]);

  function toggle(id: string) {
    setChecked(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }

  async function run() {
    if (busy || checked.size === 0) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/team/import-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_team_id: sourceId, member_ids: [...checked] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(typeof data?.error === "string" ? data.error : "가져오지 못했어요."); return; }
      setResult(data as Result);
      onDone();
    } catch {
      setError("네트워크 오류로 가져오지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  if (sources === null) return null; // 목록을 받기 전(또는 조용히 닫는 중)에는 아무것도 그리지 않는다

  const selectable = (members ?? []).filter(m => !m.already_in_team);

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="다른 팀에서 팀원 가져오기">
      <div className="bg-gray-900 border border-white/10 rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-base font-black text-white">다른 팀에서 팀원 가져오기</h2>
          <button onClick={onClose} aria-label="닫기" className="text-gray-500 hover:text-white"><X size={18} /></button>
        </div>

        <div className="px-5 pb-5 overflow-y-auto space-y-3">
          {result ? (
            <>
              <p className="text-sm font-bold text-emerald-300">{result.added}명을 가져왔어요.</p>
              {result.skipped.length > 0 && (
                <div className="text-xs text-gray-400 bg-white/5 rounded-lg px-3 py-2 space-y-0.5">
                  <p className="font-semibold text-gray-300">건너뛴 {result.skipped.length}명</p>
                  {result.skipped.map((s, i) => <p key={i}>{s.name} — {s.reason}</p>)}
                </div>
              )}
              {result.jersey_cleared.length > 0 && (
                <div className="text-xs text-amber-300 bg-amber-500/10 rounded-lg px-3 py-2 space-y-0.5">
                  <p className="font-semibold">등번호가 겹쳐서 비워 뒀어요</p>
                  {result.jersey_cleared.map((j, i) => <p key={i}>{j.name} (원래 {j.jersey_number}번)</p>)}
                </div>
              )}
              <p className="text-xs text-gray-500 leading-relaxed">
                가져온 팀원은 계정이 연결되지 않은 팀원이에요. 팀원 관리의 &quot;연결&quot;이나 초대 링크로 본인 계정과 이어 주세요. 이제 두 팀은 따로 움직여요.
              </p>
              <button onClick={onClose} className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold">확인</button>
            </>
          ) : sources.length === 0 ? (
            <>
              <p className="text-sm text-gray-400">가져올 수 있는 다른 팀이 없어요. 내가 팀장·감독·코치·회장인 다른 팀이 있어야 해요.</p>
              <button onClick={onClose} className="w-full py-3 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium">닫기</button>
            </>
          ) : (
            <>
              <p className="text-xs text-gray-500 leading-relaxed">
                이름과 등번호를 복사해요{sameSport ? "(같은 종목이라 포지션도 함께)" : ". 종목이 다르면 포지션은 비워요"}. 한 번만 복사하고, 이후에는 두 팀이 따로 움직여요.
              </p>
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5" htmlFor="import-source">가져올 팀</label>
                <select id="import-source" value={sourceId} onChange={e => setSourceId(e.target.value)}
                  className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
                  <option value="">팀 선택</option>
                  {sources.map(t => <option key={t.id} value={t.id}>{t.name}{t.sport ? ` (${sportLabel(t.sport)})` : ""}</option>)}
                </select>
              </div>

              {sourceId && members === null && <div className="flex justify-center py-6 text-gray-500"><Loader2 className="animate-spin" size={18} /></div>}

              {members && members.length === 0 && !error && <p className="text-sm text-gray-500 text-center py-4">가져올 팀원이 없어요</p>}

              {members && members.length > 0 && (
                <>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>{checked.size}명 선택</span>
                    <button type="button" className="text-emerald-400 font-semibold"
                      onClick={() => setChecked(checked.size === selectable.length ? new Set() : new Set(selectable.map(m => m.id)))}>
                      {checked.size === selectable.length ? "전체 해제" : "전체 선택"}
                    </button>
                  </div>
                  <ul className="border border-white/5 rounded-xl divide-y divide-white/5 max-h-64 overflow-y-auto">
                    {members.map(m => (
                      <li key={m.id}>
                        <label className={`flex items-center gap-3 px-3 py-2.5 ${m.already_in_team ? "opacity-40" : "cursor-pointer"}`}>
                          <input type="checkbox" className="w-4 h-4 accent-emerald-500" disabled={m.already_in_team}
                            checked={checked.has(m.id)} onChange={() => toggle(m.id)} />
                          <span className="text-sm text-white flex-1 truncate">{m.name}</span>
                          {m.jersey_number != null && <span className="text-xs text-gray-500">{m.jersey_number}번</span>}
                          {m.already_in_team && <span className="text-[10px] text-gray-500">이미 있어요</span>}
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {error && <p role="alert" className="text-xs text-red-400">{error}</p>}

              <div className="flex gap-2">
                <button onClick={onClose} className="px-5 py-3 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium">취소</button>
                <button onClick={run} disabled={busy || checked.size === 0}
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black text-sm font-bold">
                  {busy ? "가져오는 중…" : `${checked.size}명 가져오기`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
