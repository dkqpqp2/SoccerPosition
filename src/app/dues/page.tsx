"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Check, X, Settings, AlertTriangle, CreditCard, Receipt, Wallet,
  Users, MessageCircle, User, Trash2, Camera,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import DuesPhotoCheckModal from "@/components/DuesPhotoCheckModal";
import { BalanceHero, CategoryBars, FlowChart, StatTile, won } from "@/components/dues/DuesHud";
import { HUD } from "@/components/stats/HudCharts";
import { compactWon, expenseByCategory, inPeriod, monthlyFlow } from "@/lib/duesStats";
import { effectiveSport, type Sport } from "@/lib/sports";
import { positionsFor, positionMapFor } from "@/lib/positions";

interface DueMember {
  user_id: string | null;
  member_id: string;
  name: string;
  is_manual?: boolean;
  is_former?: boolean;
  status: string | null;
  custom_amount: number | null;
  effective_amount: number;
  position_discounted?: boolean; // 포지션 우대로 금액이 정해짐
  paid: boolean;
  paid_at: string | null;
  payment_amount: number | null;
}

interface Expense {
  id: string;
  title: string;
  amount: number;
  category: string;
  used_at: string;
  memo: string | null;
  created_by_name: string | null;
}

interface Income {
  id: string;
  title: string;
  amount: number;
  category: string;
  received_at: string;
  memo: string | null;
  created_by_name: string | null;
}

interface Summary {
  initial_balance: number;
  total_collected: number;
  total_income: number;
  total_expenses: number;
  balance: number;
}

const EXPENSE_CATEGORY_COLORS: Record<string, string> = {
  장비: "bg-white/5 text-gray-300 border-white/10",
  "간식/식비": "bg-white/5 text-gray-300 border-white/10",
  경기장: "bg-white/5 text-gray-300 border-white/10",
  유니폼: "bg-white/5 text-gray-300 border-white/10",
  대회: "bg-white/5 text-gray-300 border-white/10",
  기타: "bg-white/5 text-gray-300 border-white/10",
};

const INCOME_CATEGORY_COLORS: Record<string, string> = {
  벌금:  "bg-red-500/20 text-red-300 border-red-500/30",
  찬조금: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  기타:  "bg-gray-500/20 text-gray-300 border-gray-500/30",
};

const STATUS_OPTIONS = [
  { value: null,     label: "정상",  color: "bg-gray-700 text-gray-300 border-gray-600" },
  { value: "부상자", label: "부상자", color: "bg-amber-500/20 text-amber-300 border-amber-500/40" },
  { value: "취준생", label: "취준생", color: "bg-sky-500/20 text-sky-300 border-sky-500/40" },
  { value: "기타",   label: "기타",  color: "bg-white/10 text-gray-300 border-white/20" },
];

const STATUS_BADGE: Record<string, string> = {
  부상자: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  취준생: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  기타:   "bg-white/10 text-gray-400 border-white/20",
};

const MIN_MONTH = "2026-01";

function fmt(n: number) { return n.toLocaleString("ko-KR") + "원"; }

function getMonthLabel(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return `${y}년 ${mo}월`;
}
function prevM(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}
function nextM(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}
function nowMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ── 팀원 설정 패널 ──
function MemberPanel({
  member, defaultAmount, onSave, onClose,
}: {
  member: DueMember & { user_id: string };
  defaultAmount: number;
  onSave: (userId: string, status: string | null, amount: string) => Promise<void>;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<string | null>(member.status ?? null);
  const [amount, setAmount] = useState(member.custom_amount !== null ? String(member.custom_amount) : "");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave(member.user_id, status, amount);
    setSaving(false);
  };

  const isDefault = status === null && amount === "";

  return (
    <div className="mx-4 mb-2 bg-gray-800/80 border border-white/10 rounded-xl p-3">
      <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold mb-2">상태</p>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {STATUS_OPTIONS.map(opt => (
          <button
            key={String(opt.value)}
            onClick={() => {
              setStatus(opt.value);
              if (opt.value === null) setAmount("");
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
              status === opt.value
                ? opt.color + " ring-1 ring-white/20"
                : "bg-gray-700/50 text-gray-500 border-white/10 hover:border-white/20"
            }`}
          >
            <span className="inline-flex items-center gap-1">{opt.label}{status === opt.value && <Check size={11} strokeWidth={2.5} />}</span>
          </button>
        ))}
      </div>

      <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold mb-1.5">
        개인 회비
        <span className="ml-1 text-gray-600 normal-case">(비워두면 기본 {fmt(defaultAmount)} 적용)</span>
      </p>
      <div className="relative mb-3">
        <input
          type="number"
          value={amount}
          onChange={e => setAmount(e.target.value)}
          placeholder={String(defaultAmount)}
          className="w-full bg-gray-700 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50 pr-8"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">원</span>
      </div>

      <div className="flex gap-2">
        {!isDefault && (
          <button onClick={() => { setStatus(null); setAmount(""); }}
            className="px-3 py-1.5 rounded-lg text-xs text-gray-500 hover:text-red-400 border border-white/10 transition-colors">
            초기화
          </button>
        )}
        <button onClick={handleSave} disabled={saving}
          className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white text-xs font-bold transition-colors">
          {saving ? "저장 중..." : "저장"}
        </button>
        <button onClick={onClose}
          className="px-3 py-1.5 rounded-lg text-xs text-gray-500 hover:text-white border border-white/10 transition-colors">
          취소
        </button>
      </div>
    </div>
  );
}

// ── 메인 페이지 ──
export default function DuesPage() {
  const [month, setMonth] = useState(nowMonth);
  const [defaultAmount, setDefaultAmount] = useState(0);
  const [members, setMembers] = useState<DueMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [income, setIncome] = useState<Income[]>([]);
  const [summary, setSummary] = useState<Summary>({ initial_balance: 0, total_collected: 0, total_income: 0, total_expenses: 0, balance: 0 });
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [activeTab, setActiveTab] = useState<"payments" | "expenses" | "balance">("payments");

  // 기본 회비 설정
  const [editingDefault, setEditingDefault] = useState(false);
  const [defaultInput, setDefaultInput] = useState("");
  const [defaultSaving, setDefaultSaving] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);

  // 초기 잔액 설정
  const [editingInitial, setEditingInitial] = useState(false);
  const [initialInput, setInitialInput] = useState("");
  const [initialSaving, setInitialSaving] = useState(false);

  // 포지션 우대 (힘든 포지션 회비 면제·할인): 야구 포수, 축구 골키퍼 등
  const [sport, setSport] = useState<Sport>("soccer");
  const [positionDiscount, setPositionDiscount] = useState<{ positions: string[]; amount: number } | null>(null);
  const [pdEditing, setPdEditing] = useState(false);
  const [pdPositions, setPdPositions] = useState<string[]>([]);
  const [pdAmount, setPdAmount] = useState("0");
  const [pdSaving, setPdSaving] = useState(false);
  const [pdError, setPdError] = useState("");

  // 멤버 설정 패널
  const [openPanel, setOpenPanel] = useState<string | null>(null);

  // 납부 선택 (항상 체크박스 모드)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPaying, setBulkPaying] = useState(false);

  // 입금 내역 사진으로 확인
  const [showPhotoCheck, setShowPhotoCheck] = useState(false);

  // 납부 요청 알림
  const [notifying, setNotifying] = useState(false);
  const [notifySent, setNotifySent] = useState(false);
  const [duesNotif, setDuesNotif] = useState(false);

  // 지출 모달
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expForm, setExpForm] = useState({ title: "", amount: "", category: "기타", used_at: "", memo: "" });
  const [expSaving, setExpSaving] = useState(false);

  // 기타 수입 모달
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [incForm, setIncForm] = useState({ title: "", amount: "", category: "기타", received_at: "", memo: "" });
  const [incSaving, setIncSaving] = useState(false);

  // 수입·지출 목록 접기/펼치기
  const [showAllIncome, setShowAllIncome] = useState(false);
  const [showAllExpenses, setShowAllExpenses] = useState(false);
  const [flowAll, setFlowAll] = useState(false); // 수입·지출 탭: true면 연도와 상관없이 전체 기간(요약·카테고리·목록)
  const [flowPick, setFlowPick] = useState<number | null>(null); // 수입·지출 탭: 월별 그래프에서 고른 달(0~11), 선택한 달의 연도 기준

  const load = useCallback(async () => {
    setLoading(true);
    setNotifySent(false);
    const [duesRes, notifRes] = await Promise.all([
      fetch(`/api/dues/monthly?month=${month}`),
      fetch("/api/notifications"),
    ]);
    if (duesRes.ok) {
      const d = await duesRes.json();
      setDefaultAmount(d.default_amount ?? 0);
      setSport(effectiveSport(d.sport));
      setPositionDiscount(d.position_discount ?? null);
      setMembers(d.members ?? []);
      setExpenses(d.expenses ?? []);
      setIncome(d.income ?? []);
      setSummary(d.summary ?? { initial_balance: 0, total_collected: 0, total_income: 0, total_expenses: 0, balance: 0 });
    }
    if (notifRes.ok) {
      const notifs = await notifRes.json();
      setDuesNotif(notifs.some((n: { type: string; is_read: boolean }) => n.type === "dues_request" && !n.is_read));
    }
    setLoading(false);
  }, [month]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setFlowPick(null); }, [month.slice(0, 4)]);
  useEffect(() => {
    fetch("/api/user/profile").then(r => r.json())
      .then(d => { if (d.role === "owner" || d.role === "treasurer") setCanManage(true); })
      .catch(() => {});
  }, []);

  // 기본 회비 초기화
  const resetDues = async () => {
    setResetting(true);
    await fetch("/api/dues/reset", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month }),
    });
    setResetting(false);
    setShowResetConfirm(false);
    load();
  };

  // 기본 회비 저장
  const saveDefault = async () => {
    if (!defaultInput) return;
    setDefaultSaving(true);
    const res = await fetch("/api/dues/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ default_amount: parseInt(defaultInput, 10) }),
    });
    setDefaultSaving(false);
    if (res.ok) { setEditingDefault(false); load(); }
  };

  // 포지션 우대 편집 열기 (처음이면 종목의 대표 포지션 — 야구 포수, 축구 골키퍼 — 과 면제(0원)로 시작)
  const openPositionDiscount = () => {
    setPdError("");
    setPdPositions(positionDiscount?.positions ?? [sport === "baseball" ? "C" : "GK"]);
    setPdAmount(String(positionDiscount?.amount ?? 0));
    setPdEditing(true);
  };

  const savePositionDiscount = async (disable = false) => {
    setPdError("");
    const amount = Number(pdAmount);
    if (!disable) {
      if (pdPositions.length === 0) { setPdError("우대할 포지션을 한 개 이상 골라 주세요."); return; }
      if (pdAmount.trim() === "" || !Number.isInteger(amount) || amount < 0) { setPdError("금액은 0원 이상 숫자로 입력해 주세요. (0원이면 면제)"); return; }
    }
    setPdSaving(true);
    try {
      const res = await fetch("/api/dues/settings", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ position_discount: disable ? null : { positions: pdPositions, amount } }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPdError(data.error ?? "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setPdEditing(false);
      load();
    } finally {
      setPdSaving(false);
    }
  };

  // 초기 잔액 저장
  const saveInitial = async () => {
    if (initialInput === "") return;
    setInitialSaving(true);
    const res = await fetch("/api/dues/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initial_balance: parseInt(initialInput, 10) }),
    });
    setInitialSaving(false);
    if (res.ok) { setEditingInitial(false); load(); }
  };

  // 납부 처리 (manual 멤버는 member_id 사용)
  const handlePay = async (member: DueMember, cancel = false) => {
    const body = member.user_id
      ? { month, user_id: member.user_id }
      : { month, user_id: member.member_id, is_manual: true };
    const res = await fetch("/api/dues/pay", {
      method: cancel ? "DELETE" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) load();
  };

  // 일괄 납부 처리
  const handleBulkPay = async () => {
    if (selected.size === 0) return;
    setBulkPaying(true);
    await Promise.all(
      [...selected].map(memberId => {
        const m = members.find(x => x.member_id === memberId);
        const body = m?.user_id
          ? { month, user_id: m.user_id }
          : { month, user_id: memberId, is_manual: true };
        return fetch("/api/dues/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      })
    );
    setBulkPaying(false);
    setSelected(new Set());
    load();
  };

  const toggleSelect = (memberId: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(memberId) ? next.delete(memberId) : next.add(memberId);
      return next;
    });
  };

  // 팀원 설정 저장 (영구) - manual 멤버는 user_id 없어서 skip
  const saveMemberSettings = async (userId: string, status: string | null, amountStr: string) => {
    const custom_amount = amountStr === "" ? null : parseInt(amountStr, 10);
    await fetch("/api/dues/member-settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, status, custom_amount }),
    });
    setOpenPanel(null);
    load();
  };

  // 지출 추가
  const createExpense = async () => {
    if (!expForm.title || !expForm.amount || !expForm.used_at) return;
    setExpSaving(true);
    const res = await fetch("/api/dues/expenses", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: expForm.title, amount: parseInt(expForm.amount, 10),
        category: expForm.category, used_at: expForm.used_at, memo: expForm.memo || null,
      }),
    });
    setExpSaving(false);
    if (res.ok) { setShowExpenseModal(false); setExpForm({ title: "", amount: "", category: "기타", used_at: "", memo: "" }); load(); }
  };

  const deleteExpense = async (id: string) => {
    if (!confirm("지출 내역을 삭제하시겠습니까?")) return;
    const res = await fetch(`/api/dues/expenses/${id}`, { method: "DELETE" });
    if (res.ok) load();
  };

  // 기타 수입 추가
  const createIncome = async () => {
    if (!incForm.title || !incForm.amount || !incForm.received_at) return;
    setIncSaving(true);
    const res = await fetch("/api/dues/income", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: incForm.title, amount: parseInt(incForm.amount, 10),
        category: incForm.category, received_at: incForm.received_at, memo: incForm.memo || null,
      }),
    });
    setIncSaving(false);
    if (res.ok) {
      setShowIncomeModal(false);
      setIncForm({ title: "", amount: "", category: "기타", received_at: "", memo: "" });
      load();
    }
  };

  const deleteIncome = async (id: string) => {
    if (!confirm("수입 내역을 삭제하시겠습니까?")) return;
    const res = await fetch(`/api/dues/income/${id}`, { method: "DELETE" });
    if (res.ok) load();
  };

  // 포지션 우대로 0원(면제)인 팀원은 미납이 아니라 "면제"로 따로 보여 준다 (이미 납부 처리된 사람은 납부 완료 그대로)
  const isExempt = (m: DueMember) => !m.paid && !m.is_former && !!m.position_discounted && m.effective_amount === 0;
  const paid = members.filter(m => m.paid);
  const exempt = members.filter(isExempt);
  const unpaid = members.filter(m => !m.paid && !m.is_former && !isExempt(m)); // 강퇴 멤버는 일괄납부 대상 제외
  const monthCollected = paid.reduce((s, m) => s + (m.payment_amount ?? 0), 0);
  const payableCount = members.length - exempt.length;
  const paidRate = payableCount > 0 ? (paid.length / payableCount) * 100 : 0;

  // 수입·지출 탭: 위쪽 월 이동의 연도를 기준으로 그래프·요약·카테고리·목록이 모두 그 해만 보여주고, 그래프에서 달을 고르면 그 달로 더 좁힌다
  const flowYear = month.slice(0, 4);
  const flow = monthlyFlow(income, expenses, flowYear);
  const flowYm = flowPick !== null ? `${flowYear}-${String(flowPick + 1).padStart(2, "0")}` : null;
  const scope = flowYm ?? (flowAll ? "" : flowYear); // "" = 전체 기간
  const shownIncome = inPeriod(income, "received_at", scope);
  const shownExpenses = inPeriod(expenses, "used_at", scope);
  const shownIncomeSum = shownIncome.reduce((s, r) => s + r.amount, 0);
  const shownExpenseSum = shownExpenses.reduce((s, r) => s + r.amount, 0);
  const shownNet = shownIncomeSum - shownExpenseSum;
  const categories = expenseByCategory(shownExpenses);

  // 멤버 행 렌더
  const renderRow = (m: DueMember, isLast: boolean) => {
    const rowKey = m.member_id;
    const isOpen = openPanel === rowKey;
    const isChecked = selected.has(rowKey);
    const isSelectable = canManage && !m.paid && !m.is_former && !isExempt(m);

    return (
      <div key={rowKey}>
        <div
          className={`flex items-center gap-2 px-4 py-3 transition-colors ${!isLast && !isOpen ? "border-b border-white/[0.03]" : ""} ${
            isSelectable ? "cursor-pointer active:bg-white/5" : ""
          } ${isChecked ? "bg-emerald-500/5" : ""}`}
          onClick={() => { if (isSelectable) toggleSelect(rowKey); }}
        >
          {/* 납부 여부 표시 / 미납자는 체크박스 */}
          {m.paid ? (
            <Check size={16} strokeWidth={2.5} className="shrink-0 text-emerald-400" />
          ) : isExempt(m) ? (
            <span className="text-[10px] shrink-0 w-5 text-center text-gray-500">–</span>
          ) : canManage && !m.is_former ? (
            <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
              isChecked ? "border-emerald-400 bg-emerald-400" : "border-gray-600"
            }`}>
              {isChecked && <Check size={11} strokeWidth={3} className="text-gray-900" />}
            </span>
          ) : (
            <span className="text-base shrink-0 text-gray-700">○</span>
          )}

          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <span className={`text-sm font-medium truncate ${m.paid ? "text-white" : isChecked ? "text-emerald-300" : "text-gray-400"}`}>
              {m.name}
            </span>
            {m.is_manual && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 bg-sky-500/15 text-sky-400 border-sky-500/30">
                임의
              </span>
            )}
            {m.is_former && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 bg-gray-500/15 text-gray-500 border-gray-500/30">
                강퇴
              </span>
            )}
            {m.position_discounted && !m.is_former && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                {m.effective_amount === 0 ? "면제" : "포지션 우대"}
              </span>
            )}
            {m.status && !m.is_former && (
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${STATUS_BADGE[m.status] ?? "bg-gray-500/20 text-gray-400 border-gray-500/30"}`}>
                {m.status}
              </span>
            )}
          </div>

          <span className={`text-sm font-bold shrink-0 ${m.paid ? "text-emerald-400" : "text-gray-500"}`}>
            {fmt(m.paid ? (m.payment_amount ?? m.effective_amount) : m.effective_amount)}
          </span>

          {/* 납부완료 멤버만 취소 버튼 표시 */}
          {canManage && m.paid && !m.is_former && (
            <button onClick={e => { e.stopPropagation(); handlePay(m, true); }}
              className="text-[10px] text-gray-600 hover:text-red-400 transition-colors px-2 py-1 rounded-lg border border-white/5 shrink-0">
              취소
            </button>
          )}

          {canManage && !m.is_manual && !m.is_former && (
            <button onClick={e => { e.stopPropagation(); setOpenPanel(isOpen ? null : rowKey); }}
              title="상태 및 개인 금액 설정"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                isOpen ? "bg-emerald-500/20 text-emerald-400"
                  : (m.status || m.custom_amount !== null)
                    ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                    : "text-gray-600 hover:text-gray-400 hover:bg-white/5"
              }`}>
              <Settings size={14} strokeWidth={2} />
            </button>
          )}
        </div>
        {isOpen && canManage && m.user_id && (
          <MemberPanel
            member={m as DueMember & { user_id: string }}
            defaultAmount={defaultAmount}
            onSave={saveMemberSettings}
            onClose={() => setOpenPanel(null)}
          />
        )}
      </div>
    );
  };

  return (
    <AppLayout title="회비 관리" helpContent={{ items: [
      { icon: "💵", title: "월별 회비 설정", desc: "상단 설정 버튼으로 월별 회비 금액을 지정해요. 팀원별로 납부 여부를 관리할 수 있어요." },
      { icon: "✅", title: "납부 완료 처리", desc: "미납자 이름을 눌러 체크한 뒤 하단 '납부완료' 버튼으로 한 번에 처리해요." },
      { icon: "☑️", title: "전체 선택", desc: "'전체 선택' 버튼으로 미납자 전원을 한 번에 체크하고 납부 처리할 수 있어요." },
      { icon: "🛡️", title: "포지션 우대", desc: "포수·골키퍼처럼 힘든 포지션은 회비를 면제하거나 깎아 줄 수 있어요. 기본 회비 아래 '포지션 우대'에서 설정해요." },
      { icon: "💸", title: "기타 수입/지출", desc: "수입·지출 탭에서 벌금·찬조금 등 기타 수입과 지출을 기록할 수 있어요." },
      { icon: "📊", title: "잔액 현황", desc: "잔액 탭에서 총 수납·기타 수입·지출·잔액을 한눈에 볼 수 있어요." },
    ]}}>
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">

        {/* 기본 회비 설정 카드 */}
        <div className={`${HUD.panel} p-4`}>
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">DEFAULT FEE · 기본 회비</p>
              <p className="text-[10px] text-gray-600 mt-0.5">한 번 설정하면 매달 자동 적용</p>
            </div>
            {canManage && !editingDefault && (
              <div className="flex items-center gap-3">
                <button onClick={() => { setDefaultInput(String(defaultAmount || "")); setEditingDefault(true); }}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold">
                  {defaultAmount > 0 ? "수정" : "설정하기"}
                </button>
                {defaultAmount > 0 && (
                  <button onClick={() => setShowResetConfirm(true)}
                    className="text-xs text-red-400 hover:text-red-300 font-semibold">
                    초기화
                  </button>
                )}
              </div>
            )}
          </div>
          {editingDefault ? (
            <div className="flex flex-col gap-2 mt-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input type="number" value={defaultInput} onChange={e => setDefaultInput(e.target.value)}
                    placeholder="20000" autoFocus
                    className="w-full bg-gray-800 border border-emerald-500/40 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none pr-8" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">원</span>
                </div>
                <button onClick={saveDefault} disabled={defaultSaving || !defaultInput}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white text-sm font-bold whitespace-nowrap">
                  {defaultSaving ? "..." : "저장"}
                </button>
                <button onClick={() => setEditingDefault(false)} className="px-3 py-2.5 text-gray-500 hover:text-white text-sm">취소</button>
              </div>
              {defaultAmount > 0 && (
                <p className="text-[11px] text-amber-400/80 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex items-start gap-1.5">
                  <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                  <span>변경 시 <span className="font-bold">다음 달부터</span> 적용돼요. 이미 납부 처리된 이번 달은 취소 후 다시 납부해야 새 금액이 반영돼요.</span>
                </p>
              )}
            </div>
          ) : (
            <p className={`text-3xl font-black mt-1 ${defaultAmount > 0 ? "text-white" : "text-gray-700"}`}>
              {defaultAmount > 0 ? fmt(defaultAmount) : "미설정"}
            </p>
          )}
        </div>

        {/* 포지션 우대 카드 — 힘든 포지션(야구 포수, 축구 골키퍼 등)의 회비를 면제하거나 깎아 준다 */}
        {(canManage || positionDiscount) && (
          <div className={`${HUD.panel} p-4`}>
            <div className="flex items-center justify-between mb-1">
              <div>
                <p className="text-xs text-gray-500 font-semibold uppercase tracking-widest">포지션 우대</p>
                <p className="text-[10px] text-gray-600 mt-0.5">
                  {sport === "baseball" ? "포수처럼" : "골키퍼처럼"} 힘든 포지션은 회비를 면제하거나 깎아 줄 수 있어요
                </p>
              </div>
              {canManage && !pdEditing && (
                <div className="flex items-center gap-3">
                  <button onClick={openPositionDiscount} className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold">
                    {positionDiscount ? "수정" : "설정하기"}
                  </button>
                  {positionDiscount && (
                    <button onClick={() => savePositionDiscount(true)} disabled={pdSaving}
                      className="text-xs text-red-400 hover:text-red-300 font-semibold disabled:opacity-40">
                      끄기
                    </button>
                  )}
                </div>
              )}
            </div>

            {pdEditing ? (
              <div className="flex flex-col gap-3 mt-3">
                <div>
                  <p className="text-[10px] text-gray-500 font-semibold mb-1.5">우대할 포지션</p>
                  <div className="flex flex-wrap gap-1.5">
                    {positionsFor(sport).map(p => {
                      const on = pdPositions.includes(p.value);
                      return (
                        <button key={p.value} type="button" aria-pressed={on}
                          onClick={() => setPdPositions(prev => on ? prev.filter(v => v !== p.value) : [...prev, p.value])}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            on ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" : "bg-gray-800 text-gray-400 border-white/10 hover:border-white/20"}`}>
                          {p.label} <span className="text-[10px] font-normal opacity-70">{p.description}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 font-semibold mb-1.5">이 포지션의 회비 <span className="font-normal text-gray-600">(0원이면 면제)</span></p>
                  <div className="relative">
                    <input type="number" inputMode="numeric" min={0} value={pdAmount} onChange={e => setPdAmount(e.target.value)}
                      className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500/50 pr-8" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">원</span>
                  </div>
                </div>
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  팀원 프로필의 1·2지망 포지션 중 하나라도 해당하면 적용돼요. 개인 회비를 따로 정한 팀원은 그 금액이 우선이에요. 이미 납부 처리된 달은 그대로 두고, 아직 납부 전인 사람부터 바뀌어요.
                </p>
                {pdError && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{pdError}</p>}
                <div className="flex gap-2">
                  <button onClick={() => savePositionDiscount()} disabled={pdSaving}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white text-sm font-bold">
                    {pdSaving ? "저장 중..." : "저장"}
                  </button>
                  <button onClick={() => setPdEditing(false)} className="px-4 py-2.5 text-gray-500 hover:text-white text-sm">취소</button>
                </div>
              </div>
            ) : positionDiscount ? (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {positionDiscount.positions.map(v => (
                  <span key={v} className="text-xs font-bold px-2 py-0.5 rounded-full border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
                    {positionMapFor(sport)[v]?.description ?? v}
                  </span>
                ))}
                <span className="text-sm font-bold text-white ml-1">
                  {positionDiscount.amount === 0 ? "회비 면제" : `${fmt(positionDiscount.amount)}`}
                </span>
              </div>
            ) : (
              <p className="text-sm text-gray-600 mt-1">꺼져 있어요</p>
            )}
          </div>
        )}

        {/* 월 네비게이션 */}
        <div className={`flex items-center justify-between ${HUD.panel} px-3 py-2`}>
          <button onClick={() => setMonth(p => { const pr = prevM(p); return pr < MIN_MONTH ? p : pr; })}
            disabled={month <= MIN_MONTH}
            aria-label="이전 달"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-cyan-300/80 hover:text-white hover:bg-white/5 disabled:opacity-30 transition-colors text-lg">‹</button>
          <div className="text-center">
            <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">DUES · {month}</p>
            <p className="text-base font-black text-white">{getMonthLabel(month)}</p>
            {month === nowMonth() && <p className="text-[10px] text-emerald-400 font-semibold">이번 달</p>}
          </div>
          <button onClick={() => setMonth(p => nextM(p))}
            aria-label="다음 달"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-cyan-300/80 hover:text-white hover:bg-white/5 transition-colors text-lg">›</button>
        </div>

        {/* 이달 수금 현황 */}
        {!loading && members.length > 0 && (
          <div className={`${HUD.panel} px-4 py-3`}>
            <div className="flex items-end justify-between mb-2">
              <div>
                <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">COLLECTION</p>
                <p className="font-mono text-2xl text-white leading-tight">{paid.length}<span className="text-sm text-gray-500">/{payableCount}명</span></p>
              </div>
              <div className="text-right">
                <p className="font-mono text-lg leading-tight" style={{ color: HUD.win }}>{fmt(monthCollected)}</p>
                <p className="text-[11px] text-[#7fb3cc]">{getMonthLabel(month)} 납부 합계</p>
              </div>
            </div>
            <div className="flex items-center gap-2" role="img" aria-label={`납부율 ${Math.round(paidRate)}%`}>
              <div className="flex-1 h-2 bg-white/[0.05] rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${paidRate}%`, background: HUD.win }} />
              </div>
              <span className="font-mono text-xs text-gray-400 shrink-0 w-9 text-right">{Math.round(paidRate)}%</span>
            </div>
          </div>
        )}

        {/* 탭 */}
        <div className={`flex gap-1 ${HUD.panel} p-1`} role="tablist">
          {([
            { key: "payments", label: "납부 현황", icon: CreditCard },
            { key: "expenses", label: "수입·지출", icon: Receipt },
            { key: "balance",  label: "잔액 현황", icon: Wallet },
          ] as const).map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)} role="tab" aria-selected={activeTab === tab.key}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === tab.key ? "bg-cyan-400/15 text-cyan-200 border border-cyan-400/40" : "text-gray-500 hover:text-white border border-transparent"}`}>
              <tab.icon size={13} strokeWidth={2} />
              {tab.label}
            </button>
          ))}
        </div>

        {loading && <div className="text-center py-16 text-gray-600 text-sm">불러오는 중...</div>}

        {/* ── 납부 현황 탭 ── */}
        {!loading && activeTab === "payments" && (
          <div className="space-y-3">
            {/* 납부 요청 알림 배너 (미납자 본인) */}
            {duesNotif && (
              <div className="flex items-start gap-3 bg-amber-500/10 border border-amber-500/25 rounded-lg px-4 py-3">
                <Wallet size={20} strokeWidth={1.75} className="shrink-0 text-amber-400" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-amber-300">납부 요청 알림이 왔어요</p>
                  <p className="text-xs text-amber-400/70 mt-0.5">{getMonthLabel(month)} 회비를 납부해주세요.</p>
                </div>
              </div>
            )}
            {canManage && (
              <button
                onClick={() => setShowPhotoCheck(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-400 text-sm font-bold transition-colors"
              >
                <Camera size={15} strokeWidth={2} /> 입금 내역 사진으로 한꺼번에 확인
              </button>
            )}
            {/* 전체 선택/해제 버튼 */}
            {canManage && unpaid.length > 0 && (
              <div className="flex items-center justify-between">
                <button
                  onClick={() => {
                    const unpaidIds = unpaid.map(m => m.member_id);
                    const allSelected = unpaidIds.every(id => selected.has(id));
                    if (allSelected) setSelected(new Set());
                    else setSelected(new Set(unpaidIds));
                  }}
                  className="text-xs text-gray-400 hover:text-white font-semibold px-3 py-2 rounded-xl border border-white/10 hover:border-white/20 transition-colors"
                >
                  {unpaid.every(m => selected.has(m.member_id)) ? "전체 해제" : `전체 선택 (${unpaid.length}명)`}
                </button>
                {selected.size > 0 && (
                  <button onClick={() => setSelected(new Set())}
                    className="text-xs text-gray-500 hover:text-white font-semibold px-3 py-2 rounded-xl border border-white/10 transition-colors">
                    선택 해제
                  </button>
                )}
              </div>
            )}

          <div className={`${HUD.panel} overflow-hidden`}>
            {members.length === 0 ? (
              <div className="text-center py-12 text-gray-600 text-sm"><Users size={26} strokeWidth={1.5} className="mx-auto mb-2 opacity-40" /><p>팀원이 없어요</p></div>
            ) : (
              <>
                {paid.length > 0 && (
                  <div>
                    <div className="px-4 pt-4 pb-2">
                      <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold">납부 완료 · {paid.length}명</p>
                    </div>
                    {paid.map((m, i) => renderRow(m, i === paid.length - 1 && unpaid.length === 0))}
                  </div>
                )}
                {paid.length > 0 && unpaid.length > 0 && <div className="border-t border-white/5" />}
                {unpaid.length > 0 && (
                  <div>
                    <div className="px-4 pt-4 pb-2 flex items-center justify-between">
                      <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold">미납 · {unpaid.length}명</p>
                      {canManage && (
                        <button
                          onClick={async () => {
                            setNotifying(true);
                            const res = await fetch("/api/dues/notify", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ month }),
                            });
                            setNotifying(false);
                            if (res.ok) setNotifySent(true);
                          }}
                          disabled={notifying || notifySent}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border transition-colors shrink-0 ${
                            notifySent
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20"
                          }`}
                        >
                          {notifying ? (
                            "전송 중..."
                          ) : notifySent ? (
                            <span className="inline-flex items-center gap-1"><Check size={11} strokeWidth={2.5} /> 알림 전송됨</span>
                          ) : (
                            <span className="inline-flex items-center gap-1"><MessageCircle size={11} strokeWidth={2} /> 납부 요청 알림</span>
                          )}
                        </button>
                      )}
                    </div>
                    {unpaid.map((m, i) => renderRow(m, i === unpaid.length - 1))}
                  </div>
                )}
                {exempt.length > 0 && (
                  <div className={paid.length > 0 || unpaid.length > 0 ? "border-t border-white/5" : ""}>
                    <div className="px-4 pt-4 pb-2">
                      <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold">면제 · {exempt.length}명</p>
                    </div>
                    {exempt.map((m, i) => renderRow(m, i === exempt.length - 1))}
                  </div>
                )}
                {/* 상태별 현황 요약 */}
                {members.some(m => m.status) && (
                  <div className="px-4 py-3 border-t border-white/5 flex flex-wrap gap-2">
                    {STATUS_OPTIONS.filter(o => o.value && members.some(m => m.status === o.value)).map(opt => {
                      const cnt = members.filter(m => m.status === opt.value).length;
                      return (
                        <span key={String(opt.value)} className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${opt.color}`}>
                          {opt.label} {cnt}명
                        </span>
                      );
                    })}
                  </div>
                )}
                {/* 기본 회비 미설정 안내 */}
                {canManage && defaultAmount === 0 && (
                  <div className="px-4 py-3 border-t border-white/5 text-center">
                    <p className="text-xs text-gray-600">기본 회비를 먼저 설정하면 납부 체크가 가능해요</p>
                    <button onClick={() => { setActiveTab("payments"); setEditingDefault(true); setDefaultInput(""); }}
                      className="mt-1 text-xs text-emerald-400 font-semibold">지금 설정하기 →</button>
                  </div>
                )}
              </>
            )}
          </div>
          </div>
        )}

        {/* ── 수입·지출 탭 ── */}
        {!loading && activeTab === "expenses" && (
          <div className="space-y-3">
            {/* 추가 버튼 */}
            {canManage && (
              <div className="flex gap-2">
                <button onClick={() => setShowIncomeModal(true)}
                  className="flex-1 py-3 rounded-xl border border-dashed border-emerald-500/40 text-emerald-400 text-sm font-semibold hover:bg-emerald-500/5 transition-colors">
                  + 기타 수입
                </button>
                <button onClick={() => setShowExpenseModal(true)}
                  className="flex-1 py-3 rounded-xl border border-dashed border-red-500/40 text-red-400 text-sm font-semibold hover:bg-red-500/5 transition-colors">
                  + 지출 추가
                </button>
              </div>
            )}

            {(income.length > 0 || expenses.length > 0) && (
              <>
                {/* 요약: 선택한 달이 있으면 그 달, 없으면 전체 */}
                <div className={`${HUD.panel} p-3`}>
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">
                      {`CASHFLOW · ${scope || "ALL TIME"}`}
                    </p>
                    {flowYm ? (
                      <button onClick={() => setFlowPick(null)} className="text-[11px] text-cyan-300/80 hover:text-cyan-200 px-2 py-1 -my-1">
                        {flowPick! + 1}월만 보는 중 · {flowAll ? "전체" : `${flowYear}년`} 보기
                      </button>
                    ) : (
                      <div className="flex gap-1 -my-1" role="group" aria-label="보는 기간">
                        {([[false, `${flowYear}년`], [true, "전체 기간"]] as const).map(([all, label]) => (
                          <button key={label} onClick={() => setFlowAll(all)} aria-pressed={flowAll === all}
                            className={`text-[11px] px-2.5 py-1.5 rounded-md border ${flowAll === all ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-200" : "border-transparent text-gray-500 hover:text-white"}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <StatTile label="기타 수입" value={`+${compactWon(shownIncomeSum)}`} sub={`${shownIncome.length}건`} title={`기타 수입 +${won(shownIncomeSum)}`} color={HUD.win} />
                    <StatTile label="지출" value={`−${compactWon(shownExpenseSum)}`} sub={`${shownExpenses.length}건`} title={`지출 −${won(shownExpenseSum)}`} color={HUD.loss} />
                    <StatTile label="차이" value={`${shownNet > 0 ? "+" : shownNet < 0 ? "−" : ""}${compactWon(Math.abs(shownNet))}`} sub="수입−지출" title={`차이 ${won(shownNet)}`} color={shownNet > 0 ? HUD.win : shownNet < 0 ? HUD.loss : HUD.draw} />
                  </div>
                </div>

                {/* 월별 그래프 */}
                <div className={`${HUD.panel} p-3`}>
                  <p className="text-sm font-semibold text-gray-200 mb-1">{flowYear}년 월별 수입·지출</p>
                  <FlowChart year={flowYear} flow={flow} picked={flowPick} onPick={setFlowPick} />
                  <p className="mt-1 text-[10px] text-gray-600 break-keep">기타 수입(벌금·찬조금 등)과 지출만 담겨 있어요. 월 회비는 납부 현황·잔액 현황에서 봐요.</p>
                </div>

                {/* 어디에 썼나 */}
                {categories.length > 0 && (
                  <div className={`${HUD.panel} p-3`}>
                    <p className="text-sm font-semibold text-gray-200 mb-2">어디에 썼나요 · {flowYm ? `${flowPick! + 1}월` : flowAll ? "전체 기간" : `${flowYear}년`}</p>
                    <CategoryBars items={categories} />
                  </div>
                )}
              </>
            )}

            {/* 기타 수입 목록 */}
            {shownIncome.length > 0 && (
              <div>
                <p className="font-mono text-[11px] tracking-widest text-cyan-300/80 px-1 mb-1.5">INCOME · 기타 수입</p>
                <div className={`${HUD.panel} overflow-hidden`}>
                  {(showAllIncome ? shownIncome : shownIncome.slice(0, 5)).map((inc, i, arr) => (
                    <div key={inc.id} className={`flex items-start gap-3 px-4 py-3 ${i < arr.length - 1 ? "border-b border-cyan-400/10" : ""}`}>
                      <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: HUD.win }} aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${INCOME_CATEGORY_COLORS[inc.category] ?? INCOME_CATEGORY_COLORS["기타"]}`}>
                            {inc.category}
                          </span>
                          <span className="font-mono text-[10px] text-gray-500">{inc.received_at.slice(5, 7)}.{inc.received_at.slice(8, 10)}</span>
                        </div>
                        <p className="text-sm font-semibold text-white">{inc.title}</p>
                        {inc.memo && <p className="text-xs text-gray-500 mt-0.5">{inc.memo}</p>}
                        {inc.created_by_name && <p className="text-[10px] text-gray-600 mt-1 flex items-center gap-1"><User size={10} /> {inc.created_by_name}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm" style={{ color: HUD.win }}>+{fmt(inc.amount)}</span>
                        {canManage && (
                          <button onClick={() => deleteIncome(inc.id)} aria-label="수입 삭제" className="w-8 h-8 flex items-center justify-center text-gray-700 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </div>
                  ))}
                  {shownIncome.length > 5 && (
                    <button onClick={() => setShowAllIncome(v => !v)}
                      className="w-full py-2.5 text-xs text-cyan-300/80 hover:text-cyan-200 font-semibold border-t border-cyan-400/10 transition-colors">
                      {showAllIncome ? "접기 ↑" : `전체 보기 (${shownIncome.length}건) ↓`}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 지출 목록 */}
            {shownExpenses.length > 0 && (
              <div>
                <p className="font-mono text-[11px] tracking-widest text-cyan-300/80 px-1 mb-1.5">EXPENSE · 지출</p>
                <div className={`${HUD.panel} overflow-hidden`}>
                  {(showAllExpenses ? shownExpenses : shownExpenses.slice(0, 5)).map((exp, i, arr) => (
                    <div key={exp.id} className={`flex items-start gap-3 px-4 py-3 ${i < arr.length - 1 ? "border-b border-cyan-400/10" : ""}`}>
                      <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: HUD.loss }} aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${EXPENSE_CATEGORY_COLORS[exp.category] ?? EXPENSE_CATEGORY_COLORS["기타"]}`}>
                            {exp.category}
                          </span>
                          <span className="font-mono text-[10px] text-gray-500">{exp.used_at.slice(5, 7)}.{exp.used_at.slice(8, 10)}</span>
                        </div>
                        <p className="text-sm font-semibold text-white">{exp.title}</p>
                        {exp.memo && <p className="text-xs text-gray-500 mt-0.5">{exp.memo}</p>}
                        {exp.created_by_name && <p className="text-[10px] text-gray-600 mt-1 flex items-center gap-1"><User size={10} /> {exp.created_by_name}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm" style={{ color: HUD.loss }}>−{fmt(exp.amount)}</span>
                        {canManage && (
                          <button onClick={() => deleteExpense(exp.id)} aria-label="지출 삭제" className="w-8 h-8 flex items-center justify-center text-gray-700 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </div>
                  ))}
                  {shownExpenses.length > 5 && (
                    <button onClick={() => setShowAllExpenses(v => !v)}
                      className="w-full py-2.5 text-xs text-cyan-300/80 hover:text-cyan-200 font-semibold border-t border-cyan-400/10 transition-colors">
                      {showAllExpenses ? "접기 ↑" : `전체 보기 (${shownExpenses.length}건) ↓`}
                    </button>
                  )}
                </div>
              </div>
            )}

            {shownIncome.length === 0 && shownExpenses.length === 0 && (income.length > 0 || expenses.length > 0) && (
              <p className="text-center py-8 text-xs text-gray-600">{flowYm ? `${flowYear}년 ${flowPick! + 1}월` : `${flowYear}년`}에는 기록된 수입·지출이 없어요</p>
            )}

            {income.length === 0 && expenses.length === 0 && (
              <div className="text-center py-16 text-gray-600 text-sm"><Receipt size={28} strokeWidth={1.5} className="mx-auto mb-2 opacity-30" /><p>아직 내역이 없어요</p></div>
            )}
          </div>
        )}

        {/* ── 잔액 현황 탭 ── */}
        {!loading && activeTab === "balance" && (
          <div className="space-y-3">
            <BalanceHero summary={summary} />

            {canManage && (
              <div className={`${HUD.panel} p-4`}>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-sm font-semibold text-white">초기 보유 금액</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">앱 사용 전 이미 있던 회비</p>
                  </div>
                  {!editingInitial && (
                    <button onClick={() => { setInitialInput(String(summary.initial_balance)); setEditingInitial(true); }}
                      className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold">수정</button>
                  )}
                </div>
                {editingInitial ? (
                  <div className="flex items-center gap-2 mt-2">
                    <div className="relative flex-1">
                      <input type="number" value={initialInput} onChange={e => setInitialInput(e.target.value)}
                        placeholder="0" autoFocus
                        className="w-full bg-gray-800 border border-emerald-500/40 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none pr-8" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">원</span>
                    </div>
                    <button onClick={saveInitial} disabled={initialSaving || initialInput === ""}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white text-sm font-bold whitespace-nowrap">
                      {initialSaving ? "..." : "저장"}
                    </button>
                    <button onClick={() => setEditingInitial(false)} className="px-3 py-2.5 text-gray-500 hover:text-white text-sm">취소</button>
                  </div>
                ) : (
                  <p className="text-2xl font-black text-white mt-1">{fmt(summary.initial_balance)}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 납부 처리 하단 바 */}
      {selected.size > 0 && (
        <div className="fixed bottom-20 md:bottom-0 left-0 right-0 z-40 px-4 pb-6 pt-3 bg-gradient-to-t from-gray-950 via-gray-950/95 to-transparent pointer-events-none">
          <div className="max-w-2xl mx-auto pointer-events-auto">
            <div className="flex items-center gap-3 bg-gray-900 border border-white/10 rounded-lg px-4 py-3 shadow-2xl">
              <div className="flex-1">
                {selected.size === 0 ? (
                  <p className="text-sm text-gray-500">미납자를 선택하세요</p>
                ) : (
                  <>
                    <p className="text-sm font-bold text-white">{selected.size}명 선택됨</p>
                    <p className="text-xs text-emerald-400">
                      {fmt([...selected].reduce((s, mid) => {
                        const m = members.find(x => x.member_id === mid);
                        return s + (m?.effective_amount ?? 0);
                      }, 0))} 납부 처리
                    </p>
                  </>
                )}
              </div>
              <button
                onClick={handleBulkPay}
                disabled={selected.size === 0 || bulkPaying}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white text-sm font-black transition-colors whitespace-nowrap"
              >
                {bulkPaying ? "처리 중..." : (
                  <span className="inline-flex items-center gap-1">납부완료 <Check size={14} strokeWidth={3} /></span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 기타 수입 추가 모달 */}
      {showIncomeModal && (
        <div className="fixed inset-0 bg-black/70 z-50 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
          <div className="bg-gray-900 rounded-lg w-full max-w-md border border-white/10 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <h2 className="text-base font-bold text-white">기타 수입 추가</h2>
              <button onClick={() => setShowIncomeModal(false)} className="text-gray-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-gray-400 font-semibold mb-1.5 block">항목명 *</label>
                <input value={incForm.title} onChange={e => setIncForm({ ...incForm, title: e.target.value })}
                  placeholder="예: 지각 벌금, 홍길동 찬조금"
                  className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50" />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="text-xs text-gray-400 font-semibold mb-1.5 block">금액 *</label>
                  <div className="relative">
                    <input type="number" value={incForm.amount} onChange={e => setIncForm({ ...incForm, amount: e.target.value })}
                      placeholder="10000"
                      className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50 pr-8" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">원</span>
                  </div>
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-400 font-semibold mb-1.5 block">날짜 *</label>
                  <input type="date" value={incForm.received_at} onChange={e => setIncForm({ ...incForm, received_at: e.target.value })}
                    className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500/50" />
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 font-semibold mb-1.5 block">카테고리</label>
                <div className="flex gap-2">
                  {["벌금", "찬조금", "기타"].map(cat => (
                    <button key={cat} onClick={() => setIncForm({ ...incForm, category: cat })}
                      className={`flex-1 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                        incForm.category === cat
                          ? INCOME_CATEGORY_COLORS[cat]
                          : "bg-gray-800 text-gray-500 border-white/10 hover:border-white/20"
                      }`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 font-semibold mb-1.5 block">메모 (선택)</label>
                <input value={incForm.memo} onChange={e => setIncForm({ ...incForm, memo: e.target.value })}
                  placeholder="추가 설명"
                  className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50" />
              </div>
              <button onClick={createIncome} disabled={incSaving || !incForm.title || !incForm.amount || !incForm.received_at}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white text-sm font-bold transition-colors">
                {incSaving ? "저장 중..." : "수입 내역 추가"}
              </button>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* 지출 추가 모달 */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-black/70 z-50 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
          <div className="bg-gray-900 rounded-lg w-full max-w-md border border-white/10 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <h2 className="text-base font-bold text-white">지출 내역 추가</h2>
              <button onClick={() => setShowExpenseModal(false)} className="text-gray-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-gray-400 font-semibold mb-1.5 block">항목명 *</label>
                <input value={expForm.title} onChange={e => setExpForm({ ...expForm, title: e.target.value })}
                  placeholder="예: 경기장 대여"
                  className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50" />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="text-xs text-gray-400 font-semibold mb-1.5 block">금액 *</label>
                  <div className="relative">
                    <input type="number" value={expForm.amount} onChange={e => setExpForm({ ...expForm, amount: e.target.value })}
                      placeholder="50000"
                      className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50 pr-8" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">원</span>
                  </div>
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-400 font-semibold mb-1.5 block">날짜 *</label>
                  <input type="date" value={expForm.used_at} onChange={e => setExpForm({ ...expForm, used_at: e.target.value })}
                    className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500/50" />
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 font-semibold mb-1.5 block">카테고리</label>
                <div className="flex flex-wrap gap-2">
                  {["장비", "간식/식비", "경기장", "유니폼", "대회", "기타"].map(cat => (
                    <button key={cat} onClick={() => setExpForm({ ...expForm, category: cat })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        expForm.category === cat ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" : "bg-gray-800 text-gray-500 border-white/10 hover:border-white/20"}`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 font-semibold mb-1.5 block">메모 (선택)</label>
                <input value={expForm.memo} onChange={e => setExpForm({ ...expForm, memo: e.target.value })}
                  placeholder="추가 설명"
                  className="w-full bg-gray-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/50" />
              </div>
              <button onClick={createExpense} disabled={expSaving || !expForm.title || !expForm.amount || !expForm.used_at}
                className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 disabled:opacity-40 text-white text-sm font-bold transition-colors">
                {expSaving ? "저장 중..." : "지출 내역 추가"}
              </button>
            </div>
          </div>
          </div>
        </div>
      )}
      {/* 초기화 확인 모달 */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60">
          <div className="flex min-h-full items-center justify-center px-4 py-6">
          <div className="bg-gray-900 border border-white/10 rounded-lg w-full max-w-sm p-6 flex flex-col gap-4">
            <div className="text-center">
              <AlertTriangle size={36} strokeWidth={1.5} className="mx-auto mb-3 text-red-400" />
              <h3 className="font-bold text-white text-lg mb-1">회비 초기화</h3>
              <p className="text-gray-400 text-sm leading-relaxed">
                기본 회비가 <span className="text-white font-bold">0원</span>으로 초기화되고,<br />
                <span className="text-red-400 font-bold">{month}</span> 납부 기록이 <span className="text-red-400 font-bold">전체 삭제</span>돼요.<br />
                <span className="text-gray-500 text-xs mt-1 block">이 작업은 되돌릴 수 없어요.</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setShowResetConfirm(false)}
                className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 font-bold text-sm hover:bg-white/5 transition-colors">
                취소
              </button>
              <button onClick={resetDues} disabled={resetting}
                className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-400 text-white font-bold text-sm transition-colors disabled:opacity-50">
                {resetting ? "초기화 중..." : "초기화"}
              </button>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* 입금 내역 사진으로 납부 확인 */}
      {showPhotoCheck && (
        <DuesPhotoCheckModal
          month={month}
          members={members
            .filter(m => !m.is_former)
            .map(m => ({ member_id: m.member_id, user_id: m.user_id, name: m.name, effective_amount: m.effective_amount, paid: m.paid }))}
          onClose={() => setShowPhotoCheck(false)}
          onApplied={load}
        />
      )}
    </AppLayout>
  );
}
