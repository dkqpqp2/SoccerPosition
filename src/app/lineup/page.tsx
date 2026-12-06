"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Pencil, ChevronLeft, Loader2, Bell, Link2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import InstallPrompt from "@/components/InstallPrompt";
import LineupView, { LineupDiamond, type LineupData } from "@/components/lineup/LineupView";
import PickerSheet, { PickerButton, type PickerOption } from "@/components/lineup/PickerSheet";
import { useNativeApp } from "@/lib/useNativeApp";
import { BASEBALL_POSITIONS } from "@/lib/positions";

interface Member { id: string; name: string; jersey_number?: number | null; is_mercenary?: boolean }
interface MatchLite { id: string; title: string | null; match_date: string }
interface Lineup extends LineupData {
  id: string;
  match_id: string | null;
  created_at: string;
  matches?: { title: string | null; match_date: string } | null;
}
type Row = { member_id: string; position: string };

const SLOTS = 9;
const emptyRows = (): Row[] => Array.from({ length: SLOTS }, () => ({ member_id: "", position: "" }));

// "2026-06-07" → 로컬 날짜로 표시 (new Date("YYYY-MM-DD")는 UTC로 읽혀 하루 밀릴 수 있다)
function fmtDate(s: string): string {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" });
}

export default function LineupPage() {
  const { status } = useSession();
  const router = useRouter();
  const { ready, native } = useNativeApp();

  const [role, setRole] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null); // 보기 화면
  const [editing, setEditing] = useState<{ id: string | null } | null>(null); // 편집 화면(id null = 새로 만들기)

  const canManage = role === "owner" || role === "manager" || role === "coach" || role === "president";
  // 만들기·고치기는 앱에서만 (웹에서는 보기만)
  const canEdit = canManage && native;

  const nameMap = useMemo(() => Object.fromEntries(members.map(m => [m.id, m.name])), [members]);
  const nameOf = (id: string) => nameMap[id] ?? "(나간 팀원)";

  async function load() {
    const [pRes, mRes, lRes, matchRes] = await Promise.all([
      fetch("/api/user/profile"), fetch("/api/members"), fetch("/api/lineups"), fetch("/api/matches"),
    ]);
    if (pRes.ok) setRole((await pRes.json()).role ?? null);
    if (mRes.ok) setMembers(await mRes.json());
    if (lRes.ok) setLineups(await lRes.json());
    if (matchRes.ok) {
      const list = await matchRes.json();
      if (Array.isArray(list)) setMatches(list.map((m: MatchLite) => ({ id: m.id, title: m.title ?? null, match_date: m.match_date })));
    }
    setLoading(false);
  }

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
    if (status === "authenticated") void load();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const [notice, setNotice] = useState("");

  // 라인업에 든 팀원에게 알림 (관리자급이 직접 누를 때만 간다)
  async function notify(l: Lineup) {
    if (!confirm("이 라인업에 든 팀원들에게 알림을 보낼까요?")) return;
    setNotice("");
    const res = await fetch(`/api/lineups/${l.id}/notify`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setNotice(res.ok ? `${data.notified ?? 0}명에게 알림을 보냈어요.` : (typeof data?.error === "string" ? data.error : "알림을 보내지 못했어요."));
  }

  // 로그인 없이 볼 수 있는 공유 링크 복사 (웹·앱 모두 가능)
  async function copyLink(l: Lineup) {
    const url = `${window.location.origin}/share/lineup/${l.id}`;
    try {
      if (navigator.share) { await navigator.share({ title: `${l.name} 라인업`, url }); return; }
      await navigator.clipboard.writeText(url);
      setNotice("링크를 복사했어요.");
    } catch {
      // 공유 창을 닫은 경우 등은 조용히 넘어간다
    }
  }

  async function remove(l: Lineup) {
    if (!confirm(`"${l.name}" 라인업을 지울까요?`)) return;
    const res = await fetch(`/api/lineups/${l.id}`, { method: "DELETE" });
    if (res.ok) { setLineups(prev => prev.filter(x => x.id !== l.id)); if (openId === l.id) setOpenId(null); }
    else alert("지우지 못했어요. 잠시 후 다시 시도해 주세요.");
  }

  const help = { items: [
    { icon: "⚾", title: "라인업", desc: "타순 1~9번과 수비 포지션을 정하고 후보 선수를 적어 두는 화면이에요." },
    { icon: "📱", title: "앱에서 만들어요", desc: "라인업 만들기·수정은 앱에서만 돼요. 웹에서는 저장된 라인업을 볼 수 있어요." },
    { icon: "🧢", title: "지명타자", desc: "지명타자를 켜면 투수는 타순 밖에 따로 정해요." },
  ] };

  if (editing && canEdit) {
    const existing = editing.id ? lineups.find(l => l.id === editing.id) ?? null : null;
    return (
      <AppLayout title={existing ? "라인업 수정" : "새 라인업"} helpContent={help}>
        <LineupEditor
          key={editing.id ?? "new"}
          existing={existing}
          members={members}
          matches={matches}
          onCancel={() => setEditing(null)}
          onSaved={saved => {
            setLineups(prev => existing ? prev.map(l => (l.id === saved.id ? saved : l)) : [saved, ...prev]);
            setEditing(null);
            setOpenId(saved.id);
          }}
        />
      </AppLayout>
    );
  }

  const open = openId ? lineups.find(l => l.id === openId) ?? null : null;
  if (open) {
    return (
      <AppLayout title={open.name} helpContent={help}>
        <div className="p-4 space-y-4 max-w-xl mx-auto">
          <button onClick={() => { setOpenId(null); setNotice(""); }} className="flex items-center gap-1 text-sm text-gray-400 hover:text-white">
            <ChevronLeft size={16} /> 목록
          </button>
          {open.matches && (
            <p className="text-xs text-gray-500">{open.matches.title ?? "경기"} · {fmtDate(open.matches.match_date)}</p>
          )}
          <LineupView lineup={open} nameOf={nameOf} />
          {notice && <p role="status" className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{notice}</p>}
          <div className="flex gap-2">
            <button onClick={() => copyLink(open)}
              className="flex-1 flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 text-white font-bold py-2.5 rounded-xl text-sm">
              <Link2 size={14} /> 링크 공유
            </button>
            {canManage && (
              <button onClick={() => notify(open)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 font-bold py-2.5 rounded-xl text-sm">
                <Bell size={14} /> 팀원에게 알림
              </button>
            )}
          </div>
          {canEdit && (
            <div className="flex gap-2">
              <button onClick={() => setEditing({ id: open.id })}
                className="flex-1 flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 text-white font-bold py-2.5 rounded-xl text-sm">
                <Pencil size={14} /> 수정
              </button>
              <button onClick={() => remove(open)}
                className="flex items-center justify-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold px-4 py-2.5 rounded-xl text-sm">
                <Trash2 size={14} /> 삭제
              </button>
            </div>
          )}
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="라인업" helpContent={help}>
      <div className="p-4 space-y-4 max-w-xl mx-auto">
        {canManage && ready && !native && <InstallPrompt message="라인업은 앱에서 만들 수 있어요" />}

        {canEdit && (
          <button onClick={() => setEditing({ id: null })}
            className="w-full flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-3 rounded-xl text-sm">
            <Plus size={16} /> 새 라인업 만들기
          </button>
        )}

        {loading ? (
          <div className="flex justify-center py-16 text-gray-500"><Loader2 className="animate-spin" size={22} /></div>
        ) : lineups.length === 0 ? (
          <p className="text-center text-sm text-gray-500 py-16">아직 라인업이 없어요</p>
        ) : (
          <ul className="space-y-2">
            {lineups.map(l => (
              <li key={l.id}>
                <button onClick={() => setOpenId(l.id)}
                  className="w-full text-left bg-gray-900 border border-white/5 hover:border-white/15 rounded-xl px-4 py-3 transition-colors">
                  <p className="text-sm font-bold text-white truncate">{l.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {l.matches ? `${l.matches.title ?? "경기"} · ${fmtDate(l.matches.match_date)} · ` : ""}
                    타순 {l.batting_order.length}명{l.use_dh ? " · 지명타자" : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppLayout>
  );
}

/* ── 편집 화면 ── */
function LineupEditor({ existing, members, matches, onCancel, onSaved }: {
  existing: Lineup | null;
  members: Member[];
  matches: MatchLite[];
  onCancel: () => void;
  onSaved: (l: Lineup) => void;
}) {
  const known = useMemo(() => new Set(members.map(m => m.id)), [members]);
  // 나간 팀원이 들어 있던 칸은 비워서 다시 고르게 한다(서버가 활동 중 팀원만 받는다)
  const keep = (id: string | null | undefined) => (id && known.has(id) ? id : "");

  const initialRows = (): Row[] => {
    const rows = emptyRows();
    (existing?.batting_order ?? []).slice(0, SLOTS).forEach((e, i) => { rows[i] = { member_id: keep(e.member_id), position: e.position }; });
    return rows;
  };
  const [name, setName] = useState(existing?.name ?? "");
  const [useDh, setUseDh] = useState(existing?.use_dh ?? false);
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [pitcher, setPitcher] = useState(keep(existing?.pitcher_member_id));
  const [bench, setBench] = useState<string[]>((existing?.bench ?? []).filter(id => known.has(id)));
  const [matchId, setMatchId] = useState(existing?.match_id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const droppedSome = !!existing && (
    existing.batting_order.some(e => !known.has(e.member_id)) ||
    (existing.pitcher_member_id != null && !known.has(existing.pitcher_member_id)) ||
    existing.bench.some(id => !known.has(id))
  );

  const label = (m: Member) => `${m.name}${m.is_mercenary ? " (용병)" : ""}`;
  const usedMembers = new Set<string>([...rows.map(r => r.member_id), pitcher, ...bench].filter(Boolean));
  const memberById = Object.fromEntries(members.map(m => [m.id, m]));

  function setRow(i: number, patch: Partial<Row>) {
    setError("");
    setRows(prev => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  function toggleDh(on: boolean) {
    setError("");
    setUseDh(on);
    // 지명타자를 켜면 투수 자리(P)가, 끄면 지명타자 자리(DH)와 따로 정한 투수가 없어진다
    setRows(prev => prev.map(r => (on ? (r.position === "P" ? { ...r, position: "" } : r) : (r.position === "DH" ? { ...r, position: "" } : r))));
    if (!on) setPitcher("");
  }

  function toggleBench(id: string) {
    setError("");
    setBench(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }

  const draft: LineupData = {
    name,
    use_dh: useDh,
    batting_order: rows.filter(r => r.member_id && r.position),
    pitcher_member_id: useDh && pitcher ? pitcher : null,
    bench,
  };

  async function save() {
    // 비어 있는 칸은 건너뛰되, 반만 채운 칸이나 중간이 빈 타순은 막는다
    let seenEmpty = -1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const filled = !!r.member_id && !!r.position;
      const half = (!!r.member_id) !== (!!r.position);
      if (half) { setError(`${i + 1}번 타자의 선수와 포지션을 모두 골라 주세요.`); return; }
      if (!filled && seenEmpty < 0) seenEmpty = i;
      if (filled && seenEmpty >= 0) { setError(`${seenEmpty + 1}번 타순이 비어 있어요. 위에서부터 채워 주세요.`); return; }
    }
    setSaving(true); setError("");
    const body: Record<string, unknown> = {
      name,
      use_dh: useDh,
      batting_order: draft.batting_order,
      pitcher_member_id: draft.pitcher_member_id,
      bench,
    };
    if (!existing && matchId) body.match_id = matchId;
    try {
      const res = await fetch(existing ? `/api/lineups/${existing.id}` : "/api/lineups", {
        method: existing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(typeof data?.error === "string" ? data.error : "저장하지 못했어요."); return; }
      onSaved(data as Lineup);
    } catch {
      setError("네트워크 오류로 저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  // 선택 창(아래에서 올라오는 시트). 한 번에 하나만 열린다
  const [sheet, setSheet] = useState<{ kind: "player" | "position" | "pitcher" | "match"; row?: number } | null>(null);

  // 이미 쓰인 선수·포지션은 숨기지 않고 "N번 타자"처럼 이유와 함께 비활성으로 보여준다
  const usedBy: Record<string, string> = {};
  rows.forEach((r, i) => { if (r.member_id) usedBy[r.member_id] = `${i + 1}번 타자`; });
  if (pitcher) usedBy[pitcher] = "투수";
  bench.forEach(id => { usedBy[id] = "후보"; });

  const playerOptions = (current: string): PickerOption[] =>
    members.map(m => ({ value: m.id, label: label(m), disabled: m.id !== current && !!usedBy[m.id], note: m.id !== current ? usedBy[m.id] : undefined }));

  const positionOptions = (rowIdx: number): PickerOption[] => {
    const taken: Record<string, string> = {};
    rows.forEach((r, i) => { if (i !== rowIdx && r.position) taken[r.position] = `${i + 1}번 타자`; });
    return BASEBALL_POSITIONS
      .filter(p => (useDh ? p.value !== "P" : p.value !== "DH"))
      .map(p => ({ value: p.value, label: p.label, sub: p.description, disabled: !!taken[p.value], note: taken[p.value] }));
  };

  const nameById = (id: string) => (id ? label(memberById[id] ?? { id, name: "" }) : "");

  return (
    <div className="p-4 space-y-4 max-w-xl mx-auto">
      <button onClick={onCancel} className="flex items-center gap-1 text-sm text-gray-400 hover:text-white">
        <ChevronLeft size={16} /> 취소
      </button>

      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5" htmlFor="lineup-name">라인업 이름</label>
        <input id="lineup-name" value={name} onChange={e => { setName(e.target.value); setError(""); }} maxLength={60} placeholder="예: 1차 선발"
          className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
      </div>

      {!existing && matches.length > 0 && (
        <div>
          <p className="block text-xs font-semibold text-gray-400 mb-1.5">경기 연결 (선택)</p>
          <PickerButton ariaLabel="경기 연결" value={matchId} placeholder="연결 안 함" className="w-full"
            label={(() => { const m = matches.find(x => x.id === matchId); return m ? `${fmtDate(m.match_date)} · ${m.title ?? "경기"}` : ""; })()}
            onClick={() => setSheet({ kind: "match" })} />
        </div>
      )}

      <button type="button" role="switch" aria-checked={useDh} onClick={() => toggleDh(!useDh)}
        className="w-full flex items-center justify-between bg-gray-900 border border-white/5 rounded-xl px-4 min-h-[52px] text-left">
        <span className="text-sm font-semibold text-white">지명타자(DH) 사용</span>
        <span className={`relative w-11 h-6 rounded-full transition-colors ${useDh ? "bg-emerald-500" : "bg-gray-700"}`}>
          <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${useDh ? "translate-x-5" : ""}`} />
        </span>
      </button>

      {droppedSome && (
        <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
          팀을 나간 선수가 있던 칸은 비워 뒀어요. 다시 골라 주세요.
        </p>
      )}

      <div className="bg-gray-900 border border-white/5 rounded-xl p-3 space-y-2">
        <p className="text-xs font-bold text-gray-500 px-1">타순</p>
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-amber-500 text-black text-xs font-extrabold flex items-center justify-center shrink-0">{i + 1}</span>
            <PickerButton ariaLabel={`${i + 1}번 타자 선수`} value={r.member_id} label={nameById(r.member_id)} placeholder="선수 선택" className="flex-1 min-w-0"
              onClick={() => setSheet({ kind: "player", row: i })} />
            <PickerButton ariaLabel={`${i + 1}번 타자 포지션`} value={r.position} label={r.position} placeholder="포지션" className="w-24 shrink-0"
              onClick={() => setSheet({ kind: "position", row: i })} />
          </div>
        ))}
        {useDh && (
          <div className="flex items-center gap-2 pt-1 border-t border-white/5">
            <span className="w-6 h-6 rounded-full bg-gray-700 text-gray-300 text-[10px] font-bold flex items-center justify-center shrink-0">투</span>
            <PickerButton ariaLabel="투수 (타순 밖)" value={pitcher} label={nameById(pitcher)} placeholder="투수 선택 (타순 밖)" className="flex-1 min-w-0"
              onClick={() => setSheet({ kind: "pitcher" })} />
          </div>
        )}
      </div>

      <div className="bg-gray-900 border border-white/5 rounded-xl p-3">
        <p className="text-xs font-bold text-gray-500 px-1 mb-2">후보 {bench.length > 0 ? `(${bench.length}명)` : ""}</p>
        <div className="flex flex-wrap gap-1.5">
          {members.filter(m => bench.includes(m.id) || !usedMembers.has(m.id)).map(m => {
            const on = bench.includes(m.id);
            return (
              <button key={m.id} type="button" aria-pressed={on} onClick={() => toggleBench(m.id)}
                className={`text-xs px-2.5 py-1.5 rounded-full border transition-colors ${on ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold" : "bg-white/5 border-white/10 text-gray-400"}`}>
                {label(m)}
              </button>
            );
          })}
          {members.filter(m => bench.includes(m.id) || !usedMembers.has(m.id)).length === 0 && (
            <p className="text-xs text-gray-600 px-1">고를 수 있는 선수가 없어요</p>
          )}
        </div>
      </div>

      <div className="bg-gray-900/50 border border-white/5 rounded-xl p-3">
        <p className="text-xs font-bold text-gray-500 px-1 mb-1">미리보기</p>
        <LineupDiamond lineup={draft} nameOf={id => memberById[id]?.name ?? ""} />
      </div>

      {error && <p role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

      <button onClick={save} disabled={saving}
        className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-bold py-3 rounded-xl text-sm">
        {saving ? "저장 중…" : "저장"}
      </button>

      {sheet?.kind === "player" && sheet.row !== undefined && (
        <PickerSheet title={`${sheet.row + 1}번 타자 선수`} options={playerOptions(rows[sheet.row].member_id)} value={rows[sheet.row].member_id}
          clearLabel="비우기" onSelect={v => setRow(sheet.row!, { member_id: v })} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === "position" && sheet.row !== undefined && (
        <PickerSheet title={`${sheet.row + 1}번 타자 포지션`} options={positionOptions(sheet.row)} value={rows[sheet.row].position}
          clearLabel="비우기" onSelect={v => setRow(sheet.row!, { position: v })} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === "pitcher" && (
        <PickerSheet title="투수 (타순 밖)" options={playerOptions(pitcher)} value={pitcher}
          clearLabel="비우기" onSelect={v => { setPitcher(v); setError(""); }} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === "match" && (
        <PickerSheet title="경기 연결" value={matchId} clearLabel="연결 안 함" onSelect={setMatchId} onClose={() => setSheet(null)}
          options={matches.map(m => ({ value: m.id, label: fmtDate(m.match_date), sub: m.title ?? "경기" }))} />
      )}
    </div>
  );
}
