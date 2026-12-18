"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Zap, FileText, Users, AlertTriangle, Coffee, User, Check,
  StickyNote, Sparkles,
} from "lucide-react";
import { positionMapFor } from "@/lib/positions";
import AppLayout from "@/components/AppLayout";
import PositionSelect from "@/components/PositionSelect";
import ImportMembersDialog from "@/components/members/ImportMembersDialog";
import CoachingTab from "@/components/members/CoachingTab";
import JerseyBoardModal from "@/components/members/JerseyBoardModal";
import { effectiveSport, type Sport } from "@/lib/sports";

interface Member {
  id: string;
  user_id: string | null;
  name: string;
  position_1st: string | null;
  position_2nd: string | null;
  is_mercenary: boolean;
  is_cafe_mercenary: boolean;
  referrer: string | null;
  birth_year: number | null;
  jersey_number: number | null;
  stats_excluded?: boolean;
}

interface FormData {
  name: string;
  position_1st: string;
  position_2nd: string;
  jersey_number: string;
  is_mercenary: boolean;
  is_cafe_mercenary: boolean;
  referrer: string;
}

interface EvalCard {
  id: string;
  name: string;
  position_1st: string | null;
  position_2nd: string | null;
  strengths: string;
  weaknesses: string;
  notes: string;
  updated_at: string | null;
}

export default function MembersPage() {
  const { status } = useSession();
  const router = useRouter();
  const [members,   setMembers]   = useState<Member[]>([]);
  const [evals,     setEvals]     = useState<EvalCard[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [evalLoading, setEvalLoading] = useState(false);
  const [showForm,  setShowForm]  = useState(false);
  const [editId,    setEditId]    = useState<string | null>(null);
  const [form, setForm] = useState<FormData>({ name: "", position_1st: "", position_2nd: "", jersey_number: "", is_mercenary: false, is_cafe_mercenary: false, referrer: "" });
  const [tab,  setTab]  = useState<"regular" | "mercenary" | "eval" | "coaching">("regular");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const [userRole, setUserRole] = useState<string | null>(null);
  const [sport, setSport] = useState<Sport>("soccer"); // 팀 종목 — 야구 팀은 코칭 탭(축구 기준 AI 가이드)을 숨기고 야구 포지션을 보여준다
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const canManage = userRole === "owner" || userRole === "manager" || userRole === "coach" || userRole === "president";
  const [evalReadable, setEvalReadable] = useState(false); // 일반 팀원도 장단점을 볼 수 있는 팀인지(서버가 허용하면 true)
  const showEvalTab = canManage || evalReadable;
  const isOwnerRole = userRole === "owner";
  const canEditJersey = userRole === "owner" || userRole === "president"; // 등번호는 팀장·회장만 입력·수정
  const [showImport, setShowImport] = useState(false); // 다른 내 팀에서 팀원 가져오기(팀장만)
  const [jerseyBoard, setJerseyBoard] = useState<"view" | "pick" | null>(null); // 등번호 현황판 (view: 보기만, pick: 팀원 폼에서 번호 고르기)

  // 계정 연결 모달
  const [linkTarget, setLinkTarget] = useState<Member | null>(null); // 연결할 임의 추가 멤버
  const [linkingId, setLinkingId] = useState<string | null>(null); // 선택한 계정 멤버 id
  const [linking, setLinking] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
    if (status === "authenticated") { fetchMembers(); fetchUserRole(); }
  }, [status]);

  // 평가 탭 선택 시 데이터 로드
  useEffect(() => {
    if (tab === "eval") fetchEvals();
  }, [tab]);

  async function fetchUserRole() {
    const res = await fetch("/api/user/profile");
    const data = await res.json();
    setUserRole(data.role ?? null);
    setSport(effectiveSport(data.sport));
  }

  // 일반 팀원: 서버가 장단점 공개를 허용하는 팀이면 평가 탭을 보여 준다 (허용 안 하면 403 → 탭 숨김)
  useEffect(() => {
    if (status !== "authenticated" || !userRole || canManage) return;
    fetch("/api/members/evaluations").then(async res => {
      if (!res.ok) return;
      const data = await res.json();
      setEvals(Array.isArray(data) ? data : []);
      setEvalReadable(true);
    }).catch(() => {});
  }, [status, userRole, canManage]);

  async function fetchMembers() {
    const res = await fetch("/api/members");
    const data = await res.json();
    setMembers(Array.isArray(data) ? data : []);
    setLoading(false);
  }

  async function fetchEvals() {
    setEvalLoading(true);
    const res = await fetch("/api/members/evaluations");
    const data = await res.json();
    setEvals(Array.isArray(data) ? data : []);
    setEvalLoading(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const { jersey_number: _jerseyInput, ...restForm } = form;
    const payload = {
      ...restForm,
      ...(canEditJersey && { jersey_number: _jerseyInput ? parseInt(_jerseyInput) : null }),
    };
    let res: Response;
    if (editId) {
      res = await fetch(`/api/members/${editId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    } else {
      res = await fetch("/api/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    }
    setSubmitting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFormError(data.error ?? "오류가 발생했어요. 다시 시도해주세요.");
      return;
    }
    setForm({ name: "", position_1st: "", position_2nd: "", jersey_number: "", is_mercenary: false, is_cafe_mercenary: false, referrer: "" });
    setFormError(null);
    setShowForm(false); setEditId(null); fetchMembers();
  }

  async function handleDelete(member: Member) {
    const message = member.user_id
      ? "이 팀원은 로그인 계정이 연결되어 있어요. 삭제하면 이 팀에 대한 앱 접근 권한도 함께 사라져요. 정말 삭제할까요?"
      : "정말 삭제할까요?";
    if (!confirm(message)) return;
    await fetch(`/api/members/${member.id}`, { method: "DELETE" });
    fetchMembers();
  }

  // 부상 등으로 쉬는 팀원을 통계에서 잠시 빼거나 다시 넣는다 (기록은 그대로)
  async function toggleStatsExcluded(member: Member) {
    const next = !member.stats_excluded;
    setMembers(prev => prev.map(m => m.id === member.id ? { ...m, stats_excluded: next } : m)); // 낙관적 반영
    const res = await fetch(`/api/members/${member.id}/stats-exclusion`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ excluded: next }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "변경하지 못했어요. 다시 시도해주세요.");
      fetchMembers();
    }
  }

  async function handleLink() {
    if (!linkTarget || !linkingId) return;
    setLinking(true);
    const res = await fetch(`/api/members/${linkTarget.id}/link`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_member_id: linkingId }),
    });
    setLinking(false);
    if (res.ok) {
      setLinkTarget(null);
      setLinkingId(null);
      fetchMembers();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "연결 실패. 다시 시도해주세요.");
    }
  }

  function handleEdit(member: Member) {
    setForm({ name: member.name, position_1st: member.position_1st || "", position_2nd: member.position_2nd || "", jersey_number: member.jersey_number != null ? String(member.jersey_number) : "", is_mercenary: member.is_mercenary, is_cafe_mercenary: member.is_cafe_mercenary, referrer: member.referrer || "" });
    setEditId(member.id); setShowForm(true);
  }

  const regularMembers   = members.filter(m => !m.is_mercenary);
  const mercenaryMembers = members.filter(m => m.is_mercenary);
  const allDisplayed     = tab === "regular" ? regularMembers : mercenaryMembers;
  const totalPages       = Math.ceil(allDisplayed.length / PAGE_SIZE);
  const displayedMembers = allDisplayed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <AppLayout title="팀원 관리" helpContent={{ items: [
      { icon: "👤", title: "정규팀원 추가", desc: "대시보드의 초대 코드를 팀원에게 공유하면, 팀원이 직접 가입 후 자동으로 등록돼요." },
      { icon: "⚡", title: "용병 추가", desc: "+ 용병 버튼으로 단기 참가자를 등록해요. 정규 통계에 포함되지 않아요." },
      { icon: "🎯", title: "선호 포지션", desc: "각 팀원에게 1순위·2순위 포지션을 설정하면 포지션 배정 시 자동으로 반영돼요." },
      { icon: "📋", title: "평가 탭", desc: "관리자는 팀원별 능력치와 메모를 기록할 수 있어요. 팀원 본인만 볼 수 있어요." },
      { icon: "📊", title: "팀원 통계", desc: "팀 통계 페이지에서 각 팀원의 골·어시스트 기록을 확인할 수 있어요." },
    ]}}>
      {/* 상단 버튼 */}
      <div className="flex justify-end gap-2 px-4 pt-4">
        {tab !== "eval" && tab !== "coaching" && (
          <button onClick={() => setJerseyBoard("view")}
            className="bg-white/10 hover:bg-white/15 text-white font-bold px-3 py-1.5 rounded-xl text-sm transition-colors">
            등번호 현황
          </button>
        )}
        {isOwnerRole && tab !== "eval" && tab !== "coaching" && (
          <button onClick={() => setShowImport(true)}
            className="bg-white/10 hover:bg-white/15 text-white font-bold px-3 py-1.5 rounded-xl text-sm transition-colors">
            다른 팀에서 가져오기
          </button>
        )}
        {canManage && tab !== "eval" && tab !== "coaching" && (
          <button
            onClick={() => { setForm({ name: "", position_1st: "", position_2nd: "", jersey_number: "", is_mercenary: true, is_cafe_mercenary: false, referrer: "" }); setEditId(null); setShowForm(true); }}
            className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-3 py-1.5 rounded-xl text-sm transition-colors">
            + 용병
          </button>
        )}
      </div>

      {/* 탭 */}
      <div className="flex border-b border-white/5 bg-gray-900/50 mt-2">
        <button onClick={() => { setTab("regular"); setPage(1); }}
          className={`flex-1 py-3 text-sm font-bold transition-colors ${tab === "regular" ? "text-emerald-400 border-b-2 border-emerald-400" : "text-gray-600 hover:text-gray-400"}`}>
          정규 팀원 <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full ${tab === "regular" ? "bg-emerald-500/20 text-emerald-400" : "bg-white/5 text-gray-600"}`}>{regularMembers.length}</span>
        </button>
        <button onClick={() => { setTab("mercenary"); setPage(1); }}
          className={`flex-1 py-3 text-sm font-bold transition-colors flex items-center justify-center gap-1 ${tab === "mercenary" ? "text-amber-400 border-b-2 border-amber-400" : "text-gray-600 hover:text-gray-400"}`}>
          <Zap size={14} strokeWidth={2} /> 용병 <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full ${tab === "mercenary" ? "bg-amber-500/20 text-amber-400" : "bg-white/5 text-gray-600"}`}>{mercenaryMembers.length}</span>
        </button>
        {showEvalTab && (
          <button onClick={() => setTab("eval")}
            className={`flex-1 py-3 text-sm font-bold transition-colors flex items-center justify-center gap-1 ${tab === "eval" ? "text-sky-400 border-b-2 border-sky-400" : "text-gray-600 hover:text-gray-400"}`}>
            <FileText size={14} strokeWidth={2} /> 평가
          </button>
        )}
        {canManage && sport === "soccer" && (
          <button onClick={() => setTab("coaching")}
            className={`flex-1 py-3 text-sm font-bold transition-colors flex items-center justify-center gap-1 ${tab === "coaching" ? "text-violet-400 border-b-2 border-violet-400" : "text-gray-600 hover:text-gray-400"}`}>
            <Sparkles size={14} strokeWidth={2} /> 코칭
          </button>
        )}
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 flex flex-col" style={{ minHeight: "calc(100vh - 140px)" }}>

        {/* ── 평가 탭 ── */}
        {tab === "coaching" && canManage && sport === "soccer" ? (
          <CoachingTab />
        ) : tab === "eval" ? (
          evalLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : evals.length === 0 ? (
            <div className="text-center py-16 text-gray-600">
              <FileText size={40} strokeWidth={1.5} className="opacity-30 mx-auto mb-3" />
              <p>팀원이 없어요</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {evals.map(ev => (
                <EvalCard
                  key={ev.id}
                  ev={ev}
                  canEdit={canManage}
                  onEdit={() => router.push(`/members/${ev.id}`)}
                />
              ))}
            </div>
          )

        /* ── 정규/용병 탭 ── */
        ) : loading ? (
          <div className="flex items-center justify-center py-16"><div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" /></div>
        ) : displayedMembers.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            {tab === "regular"
              ? <Users size={40} strokeWidth={1.5} className="opacity-30 mx-auto mb-3" />
              : <Zap size={40} strokeWidth={1.5} className="opacity-30 mx-auto mb-3" />}
            <p>{tab === "regular" ? "정규 팀원이 없어요" : "용병이 없어요"}</p>
            {canManage && <button onClick={() => { setForm({ name: "", position_1st: "", position_2nd: "", jersey_number: "", is_mercenary: tab === "mercenary", is_cafe_mercenary: false, referrer: "" }); setEditId(null); setShowForm(true); }} className="mt-4 text-sm text-emerald-400 font-bold hover:text-emerald-300">+ 추가하기</button>}
          </div>
        ) : (
          <>
            <div className="bg-gray-900 border border-white/5 rounded-lg overflow-hidden">
              {displayedMembers.map((member, idx) => (
                <MemberRow key={member.id} member={member} isLast={idx === displayedMembers.length - 1}
                  onEdit={handleEdit} onDelete={handleDelete} isMercenary={member.is_mercenary}
                  canManage={canManage} onDetail={id => router.push(`/members/${id}`)}
                  onLink={m => setLinkTarget(m)} onToggleExcluded={toggleStatsExcluded} sport={sport} />
              ))}
            </div>

            <div className="mt-auto pt-6">
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium bg-white/5 border border-white/5 text-gray-400 disabled:opacity-30 hover:bg-white/10 transition-colors">← 이전</button>
                  <div className="flex gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                      <button key={p} onClick={() => setPage(p)}
                        className={`w-8 h-8 rounded-lg text-sm font-bold transition-colors ${p === page ? "bg-emerald-500 text-black" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}>{p}</button>
                    ))}
                  </div>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium bg-white/5 border border-white/5 text-gray-400 disabled:opacity-30 hover:bg-white/10 transition-colors">다음 →</button>
                </div>
              )}
              <p className="text-center text-xs text-gray-600 mt-2">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, allDisplayed.length)} / 총 {allDisplayed.length}명
              </p>
            </div>
          </>
        )}
      </div>

      {/* 계정 연결 모달 */}
      {linkTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="absolute inset-0 bg-black/70" onClick={() => { setLinkTarget(null); setLinkingId(null); }} />
          <div className="flex min-h-full items-center justify-center px-4 py-6">
            <div className="relative bg-gray-900 border border-white/10 w-full max-w-md rounded-lg shadow-2xl p-6 z-10"
              onClick={e => e.stopPropagation()}>
              <h2 className="font-bold text-white text-lg mb-1">계정 연결</h2>
              <p className="text-sm text-gray-400 mb-5">
                <span className="text-sky-400 font-semibold">{linkTarget.name}</span>님을 아래 계정과 연결할게요. 납부 기록이 모두 이전됩니다.
              </p>

              {/* 연결 가능한 계정 멤버 목록 */}
              <div className="flex flex-col gap-2 mb-5 max-h-60 overflow-y-auto">
                {members.filter(m => m.user_id && !m.is_mercenary).length === 0 ? (
                  <p className="text-sm text-gray-600 text-center py-4">연결 가능한 계정이 없어요</p>
                ) : (
                  members.filter(m => m.user_id && !m.is_mercenary).map(m => (
                    <button
                      key={m.id}
                      onClick={() => setLinkingId(m.id)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-colors ${
                        linkingId === m.id
                          ? "border-sky-400/60 bg-sky-500/10"
                          : "border-white/10 bg-white/3 hover:bg-white/5"
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        linkingId === m.id ? "bg-sky-500/20 text-sky-400" : "bg-white/5 text-gray-400"
                      }`}>
                        {m.name.charAt(0)}
                      </div>
                      <div>
                        <p className={`text-sm font-semibold ${linkingId === m.id ? "text-sky-300" : "text-white"}`}>{m.name}</p>
                        <p className="text-xs text-gray-500">{m.position_1st ?? "포지션 미설정"}</p>
                      </div>
                      {linkingId === m.id && (
                        <Check size={15} className="ml-auto text-sky-400" />
                      )}
                    </button>
                  ))
                )}
              </div>

              {linkingId && (
                <div className="mb-4 px-4 py-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-400 flex items-start gap-1.5">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>연결 후에는 되돌릴 수 없어요. 기존 계정 팀원 항목은 삭제되고, <b>{linkTarget.name}</b>님의 기록이 선택한 계정으로 이전돼요.</span>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={handleLink}
                  disabled={!linkingId || linking}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black py-3 rounded-xl font-bold transition-colors"
                >
                  {linking ? "연결 중..." : "계정 연결"}
                </button>
                <button
                  onClick={() => { setLinkTarget(null); setLinkingId(null); }}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-gray-400 py-3 rounded-xl font-bold transition-colors"
                >
                  취소
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 모달 폼 */}
      {jerseyBoard && (
        <JerseyBoardModal
          members={members}
          selfMemberId={jerseyBoard === "pick" ? editId : null}
          initialNumber={jerseyBoard === "pick" && form.jersey_number !== "" && Number.isInteger(Number(form.jersey_number)) ? Number(form.jersey_number) : null}
          onPick={jerseyBoard === "pick" ? n => setForm(f => ({ ...f, jersey_number: String(n) })) : undefined}
          onClose={() => setJerseyBoard(null)}
        />
      )}
      {showImport && isOwnerRole && <ImportMembersDialog onClose={() => setShowImport(false)} onDone={() => { void fetchMembers(); }} />}
      {showForm && canManage && (
        <div className="fixed inset-0 z-50 bg-black/70 overflow-y-auto" onClick={() => { setShowForm(false); setEditId(null); setFormError(null); }}>
          <div className="flex min-h-full items-center justify-center px-4 py-6">
          <form onSubmit={handleSubmit}
            className="relative bg-gray-900 border border-white/10 w-full max-w-md rounded-lg shadow-2xl p-6 z-10"
            onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-white text-lg mb-5">{editId ? "팀원 수정" : "팀원 추가"}</h2>
            {formError && (
              <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400 font-medium flex items-start gap-1.5">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs text-gray-500 mb-1 block">이름 *</label>
                <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-gray-800 border border-white/10 text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-600"
                  placeholder="팀원 이름" required autoFocus />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">1순위 포지션</label>
                <PositionSelect sport={sport} value={form.position_1st} onChange={v => setForm({ ...form, position_1st: v })} />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">2순위 포지션</label>
                <PositionSelect sport={sport} value={form.position_2nd} onChange={v => setForm({ ...form, position_2nd: v })} />
              </div>
              {canEditJersey ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-gray-500">등번호</label>
                    <button type="button" onClick={() => setJerseyBoard("pick")} className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold">쓰는 번호 보기</button>
                  </div>
                  <input type="number" value={form.jersey_number} onChange={e => setForm({ ...form, jersey_number: e.target.value })}
                    min={0} max={999} inputMode="numeric"
                    className="w-full bg-gray-800 border border-white/10 text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    placeholder="예: 7" />
                </div>
              ) : editId && (
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">등번호</label>
                  <div className="bg-gray-800/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400">
                    {form.jersey_number || "미설정"} <span className="text-xs text-gray-600">· 팀장·회장만 수정 가능</span>
                  </div>
                </div>
              )}

              {/* 용병 토글 */}
              <div
                className={`flex items-center justify-between px-4 py-3 rounded-xl border-2 cursor-pointer transition-colors ${form.is_mercenary ? "border-amber-400/50 bg-amber-500/10" : "border-white/10 bg-white/3"}`}
                onClick={() => setForm({ ...form, is_mercenary: !form.is_mercenary, is_cafe_mercenary: false, referrer: "" })}
              >
                <div>
                  <p className={`font-medium text-sm flex items-center gap-1 ${form.is_mercenary ? "text-amber-400" : "text-gray-400"}`}><Zap size={14} strokeWidth={2} /> 용병</p>
                  <p className="text-xs text-gray-600">정규 팀원이 아닌 용병</p>
                </div>
                <div className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${form.is_mercenary ? "bg-amber-400" : "bg-gray-700"}`}>
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_mercenary ? "translate-x-6" : "translate-x-1"}`} />
                </div>
              </div>

              {form.is_mercenary && (
                <>
                  <div
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border-2 cursor-pointer transition-colors ${form.is_cafe_mercenary ? "border-sky-400/50 bg-sky-500/10" : "border-white/10 bg-white/3"}`}
                    onClick={() => setForm({ ...form, is_cafe_mercenary: !form.is_cafe_mercenary, referrer: form.is_cafe_mercenary ? form.referrer : "" })}
                  >
                    <div>
                      <p className={`font-medium text-sm flex items-center gap-1 ${form.is_cafe_mercenary ? "text-sky-400" : "text-gray-400"}`}><Coffee size={14} strokeWidth={2} /> 카페용병</p>
                      <p className="text-xs text-gray-600">카페를 통해 구한 용병</p>
                    </div>
                    <div className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${form.is_cafe_mercenary ? "bg-sky-400" : "bg-gray-700"}`}>
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_cafe_mercenary ? "translate-x-6" : "translate-x-1"}`} />
                    </div>
                  </div>

                  {!form.is_cafe_mercenary && (
                    <div>
                      <label className="text-xs text-gray-500 mb-1 block">누구 지인? (선택)</label>
                      <input type="text" value={form.referrer} onChange={e => setForm({ ...form, referrer: e.target.value })}
                        className="w-full bg-gray-800 border border-amber-500/20 text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder-gray-600"
                        placeholder="예: 김철수" />
                      {form.referrer && <p className="text-xs text-amber-400 mt-1">표시: <b>{form.name || "이름"} ({form.referrer}지인)</b></p>}
                    </div>
                  )}
                </>
              )}

              <div className="flex gap-3 pt-1">
                <button type="submit" disabled={submitting} className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black py-3 rounded-xl font-bold transition-colors">
                  {submitting ? "처리 중..." : editId ? "수정 완료" : "추가"}
                </button>
                <button type="button" onClick={() => { setShowForm(false); setEditId(null); setFormError(null); setForm({ name: "", position_1st: "", position_2nd: "", jersey_number: "", is_mercenary: false, is_cafe_mercenary: false, referrer: "" }); }}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-gray-400 py-3 rounded-xl font-bold transition-colors">취소</button>
              </div>
            </div>
          </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

/* ── 평가 카드 (한눈에 보기) ── */
function EvalCard({ ev, canEdit, onEdit }: {
  ev: EvalCard; canEdit: boolean; onEdit: () => void;
}) {
  const hasContent = ev.strengths || ev.weaknesses || ev.notes;

  return (
    <div className={`bg-gray-900 border rounded-lg p-4 transition-colors ${
      hasContent ? "border-white/10" : "border-white/5 opacity-60"
    }`}>
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center"><User size={15} className="text-emerald-400" /></div>
          <div>
            <p className="font-bold text-white text-sm">{ev.name}</p>
            <div className="flex gap-1 mt-0.5">
              {ev.position_1st && (
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded-full">{ev.position_1st}</span>
              )}
              {ev.position_2nd && (
                <span className="text-[10px] bg-sky-500/10 text-sky-400 px-1.5 py-0.5 rounded-full">{ev.position_2nd}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {ev.updated_at && (
            <span className="text-[10px] text-gray-600">
              {new Date(ev.updated_at).toLocaleDateString("ko-KR", { month: "short", day: "numeric" })}
            </span>
          )}
          {canEdit && (
            <button onClick={onEdit}
              className="text-xs text-sky-400 hover:text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 px-2.5 py-1 rounded-lg transition-colors font-semibold">
              수정
            </button>
          )}
        </div>
      </div>

      {hasContent ? (
        <div className="space-y-2">
          {ev.strengths && (
            <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl px-3 py-2.5">
              <p className="text-[11px] font-bold text-emerald-400 mb-1 flex items-center gap-1"><Check size={11} /> 장점</p>
              <p className="text-sm text-gray-300 whitespace-pre-wrap leading-relaxed">{ev.strengths}</p>
            </div>
          )}
          {ev.weaknesses && (
            <div className="bg-red-500/5 border border-red-500/10 rounded-xl px-3 py-2.5">
              <p className="text-[11px] font-bold text-red-400 mb-1 flex items-center gap-1"><AlertTriangle size={11} /> 단점 / 개선점</p>
              <p className="text-sm text-gray-300 whitespace-pre-wrap leading-relaxed">{ev.weaknesses}</p>
            </div>
          )}
          {ev.notes && (
            <div className="bg-white/3 border border-white/5 rounded-xl px-3 py-2.5">
              <p className="text-[11px] font-bold text-gray-500 mb-1 flex items-center gap-1"><StickyNote size={11} /> 메모</p>
              <p className="text-sm text-gray-400 whitespace-pre-wrap leading-relaxed">{ev.notes}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-3">
          <p className="text-xs text-gray-700">아직 작성된 평가가 없어요</p>
          {canEdit && (
            <button onClick={onEdit} className="mt-1.5 text-xs text-sky-400 hover:text-sky-300 font-semibold">
              + 평가 작성하기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ── 팀원 행 ── */
function MemberRow({ member, isLast, onEdit, onDelete, isMercenary = false, canManage = false, onDetail, onLink, onToggleExcluded, sport = "soccer" }: {
  member: Member; isLast: boolean; onEdit: (m: Member) => void; onDelete: (m: Member) => void;
  canManage?: boolean; isMercenary?: boolean; onDetail?: (id: string) => void; onLink?: (m: Member) => void;
  onToggleExcluded?: (m: Member) => void; sport?: Sport;
}) {
  const POSITION_MAP = positionMapFor(sport);
  const age = member.birth_year ? new Date().getFullYear() - member.birth_year : null;
  const isManual = !member.user_id; // 임의 추가된 팀원 (계정 없음)

  return (
    <div className={`px-4 py-3 ${!isLast ? "border-b border-white/5" : ""} ${isManual ? "bg-sky-500/3" : ""}`}>
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => !isMercenary && onDetail?.(member.id)}
            className={`text-sm font-semibold transition-colors flex items-center ${
              isMercenary ? "text-amber-300 cursor-default" : "text-white hover:text-emerald-400"
            }`}
          >
            {member.jersey_number != null && <span className="text-gray-500 font-normal mr-1">{member.jersey_number}</span>}
            {member.name}{isMercenary && <Zap size={11} strokeWidth={2} className="ml-1" />}
          </button>
          {/* 임의 추가 배지 */}
          {isManual && (
            <span className="text-[10px] text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 rounded-full font-medium">임의추가</span>
          )}
          {!isMercenary && !isManual && (
            age
              ? <span className="text-xs text-gray-500 bg-white/5 px-1.5 py-0.5 rounded-full">만 {age}세</span>
              : <span className="text-xs text-gray-700">나이 미설정</span>
          )}
          {!isMercenary && member.stats_excluded && (
            <span className="text-[10px] text-red-400 bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded-full font-medium">🩹 통계 제외 중</span>
          )}
          {isMercenary && member.is_cafe_mercenary && (
            <span className="text-xs text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 rounded-full flex items-center gap-1"><Coffee size={11} /> 카페용병</span>
          )}
          {isMercenary && !member.is_cafe_mercenary && member.referrer && (
            <span className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-full">{member.referrer}지인</span>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          {!isMercenary && (
            <button onClick={() => onDetail?.(member.id)}
              className="text-xs text-emerald-400 hover:text-emerald-300 px-2 py-1 rounded-lg hover:bg-emerald-500/10 transition-colors font-semibold">
              <FileText size={13} />
            </button>
          )}
          {canManage && (
            <>
              {isManual && !isMercenary && onLink && (
                <button onClick={() => onLink(member)}
                  className="text-xs text-sky-400 hover:text-sky-300 px-2 py-1 rounded-lg hover:bg-sky-500/10 transition-colors font-semibold">
                  연결
                </button>
              )}
              {!isMercenary && onToggleExcluded && (
                <button onClick={() => onToggleExcluded(member)}
                  title={member.stats_excluded ? "다시 골·어시 통계에 포함해요" : "부상 등으로 쉬는 동안 골·어시 통계에서 빼요 (기록은 그대로 남아요)"}
                  className={`text-xs px-2 py-1 rounded-lg transition-colors font-semibold ${
                    member.stats_excluded
                      ? "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                      : "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                  }`}>
                  {member.stats_excluded ? "통계 복귀" : "통계 제외"}
                </button>
              )}
              <button onClick={() => onEdit(member)} className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded-lg hover:bg-white/10 transition-colors">수정</button>
              <button onClick={() => onDelete(member)} className="text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded-lg hover:bg-red-500/10 transition-colors">삭제</button>
            </>
          )}
        </div>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {member.position_1st ? (
          <span className="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full">
            {member.position_1st} · {POSITION_MAP[member.position_1st]?.description}
          </span>
        ) : (
          <span className="text-xs text-gray-700">1순위 미설정</span>
        )}
        {member.position_2nd && (
          <span className="text-xs bg-sky-500/15 text-sky-400 border border-sky-500/20 px-2 py-0.5 rounded-full">
            {member.position_2nd} · {POSITION_MAP[member.position_2nd]?.description}
          </span>
        )}
      </div>
    </div>
  );
}
