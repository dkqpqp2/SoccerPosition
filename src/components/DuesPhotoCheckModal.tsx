"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, X } from "lucide-react";
import { useAiConsent } from "@/components/AiConsent";
import { matchDeposits, type Deposit, type MatchMember, type MatchResult } from "@/lib/duesPhotoMatch";
import { PHOTO_INCOME_CATEGORIES, defaultIncomeTitle, depositDate, type PhotoAction, type PhotoIncomeCategory } from "@/lib/duesPhotoApply";

export interface PhotoCheckMember extends MatchMember {
  user_id: string | null;
}

const MAX_IMAGES = 6;
const MAX_SIDE = 1568; // AI가 읽는 최대 크기 — 이보다 크면 어차피 줄여서 읽는다

interface Shot { id: number; url: string }

const fmt = (n: number) => `${n.toLocaleString()}원`;

interface IncomeForm { category: PhotoIncomeCategory; title?: string; date?: string }

interface DuesTask { kind: "dues"; key: string; label: string; memberId: string; userId: string | null; deposited: number; recorded: number }
interface IncomeTask { kind: "income"; key: string; label: string; amount: number; category: string; title: string; date: string }
type Task = DuesTask | IncomeTask;
type Outcome = "ok" | "fail" | "dup";
interface TaskResult { task: Task; outcome: Outcome }
interface Report {
  results: TaskResult[];
  leftovers: { skipped: { name: string; total: number }[]; alreadyPaid: string[]; noDeposit: string[]; unmatched: Deposit[]; otherMonth: number };
}

/** 사진을 긴 변 1568px 이하 JPEG로 줄여 data URL로 만든다 (요청 용량·AI 읽기 한도에 맞춤) */
async function fileToDataUrl(file: Blob): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image load failed"));
      el.src = src;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(src);
  }
}

export default function DuesPhotoCheckModal({
  month,
  members,
  onClose,
  onApplied,
}: {
  month: string; // "2026-11"
  members: PhotoCheckMember[];
  onClose: () => void;
  onApplied: () => void;
}) {
  const monthNum = Number(month.split("-")[1]);
  const { ensureAccepted, consentModal } = useAiConsent();
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState<"read" | "apply" | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [readCount, setReadCount] = useState(0);
  // 줄마다 고른 처리: m:<팀원id>(회비로 처리한 입금 줄) / u:<번호>(누군지 못 찾은 입금). 기본은 "처리 안 함"
  const [actions, setActions] = useState<Record<string, PhotoAction>>({});
  const [incForms, setIncForms] = useState<Record<string, IncomeForm>>({});
  const [report, setReport] = useState<Report | null>(null);
  const nextId = useRef(1);
  const fileRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback(async (files: Blob[]) => {
    setError("");
    const images = files.filter(f => f.type.startsWith("image/"));
    if (images.length === 0) return;
    const room = MAX_IMAGES - shotsRef.current.length;
    if (room <= 0) { setError(`사진은 ${MAX_IMAGES}장까지 올릴 수 있어요.`); return; }
    try {
      const urls = await Promise.all(images.slice(0, room).map(fileToDataUrl));
      setShots(prev => [...prev, ...urls.map(url => ({ id: nextId.current++, url }))].slice(0, MAX_IMAGES));
      if (images.length > room) setError(`사진은 ${MAX_IMAGES}장까지만 담겼어요.`);
    } catch {
      setError("사진을 열지 못했어요. 다른 사진으로 시도해 주세요.");
    }
  }, []);

  // 최신 장수를 붙여넣기 핸들러에서도 쓰기 위한 ref
  const shotsRef = useRef<Shot[]>([]);
  shotsRef.current = shots;

  // 화면 어디서든 Ctrl+V / 길게 눌러 붙여넣기로 사진 추가
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.some(f => f.type.startsWith("image/"))) {
        e.preventDefault();
        addFiles(files);
      }
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [addFiles]);

  async function analyze() {
    if (shots.length === 0 || busy) return;
    if (!(await ensureAccepted())) return;
    setBusy("read");
    setError("");
    try {
      const res = await fetch("/api/dues/photo-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: shots.map(s => s.url) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "사진을 읽지 못했어요."); return; }
      const deposits: Deposit[] = Array.isArray(data.transactions) ? data.transactions : [];
      const r = matchDeposits(deposits, members, monthNum);
      setReadCount(deposits.length);
      setResult(r);
      setActions(Object.fromEntries(r.matches.filter(m => m.suggestChecked).map(m => [`m:${m.member_id}`, "dues" as PhotoAction])));
      setIncForms({});
      setReport(null);
    } catch {
      setError("네트워크 오류가 났어요. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  const actionOf = (key: string): PhotoAction => actions[key] ?? "skip";
  const setAction = (key: string, a: PhotoAction) => setActions(prev => ({ ...prev, [key]: a }));
  const formOf = (key: string): IncomeForm => incForms[key] ?? { category: "기타" };
  const patchForm = (key: string, patch: Partial<IncomeForm>) => setIncForms(prev => ({ ...prev, [key]: { ...(prev[key] ?? { category: "기타" }), ...patch } }));

  // 고른 처리를 실제로 할 일 목록으로 바꾼다 (회비로 처리 / 기타 수입으로 기록)
  function buildTasks(): Task[] {
    if (!result) return [];
    const tasks: Task[] = [];
    for (const m of result.matches) {
      if (m.alreadyPaid) continue;
      const key = `m:${m.member_id}`;
      const a = actionOf(key);
      const member = members.find(x => x.member_id === m.member_id);
      if (a === "dues" && member) {
        tasks.push({ kind: "dues", key, label: m.name, memberId: m.member_id, userId: member.user_id, deposited: m.total, recorded: m.expected });
      } else if (a === "income") {
        const f = formOf(key);
        const names = m.deposits.map(d => d.name);
        tasks.push({
          kind: "income", key, label: m.name, amount: m.total, category: f.category,
          title: (f.title ?? defaultIncomeTitle(names, f.category)).trim(),
          date: f.date ?? depositDate(m.deposits[m.deposits.length - 1], month),
        });
      }
    }
    result.unmatched.forEach((d, i) => {
      const key = `u:${i}`;
      if (actionOf(key) !== "income") return;
      const f = formOf(key);
      tasks.push({
        kind: "income", key, label: d.name, amount: d.amount, category: f.category,
        title: (f.title ?? defaultIncomeTitle([d.name], f.category)).trim(),
        date: f.date ?? depositDate(d, month),
      });
    });
    return tasks;
  }

  const postDues = async (t: DuesTask): Promise<TaskResult> => {
    const body = t.userId ? { month, user_id: t.userId } : { month, user_id: t.memberId, is_manual: true };
    try {
      const res = await fetch("/api/dues/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { task: t, outcome: res.ok ? "ok" : "fail" };
    } catch {
      return { task: t, outcome: "fail" };
    }
  };

  const postIncome = async (t: IncomeTask): Promise<TaskResult> => {
    try {
      const res = await fetch("/api/dues/income", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: t.title, amount: t.amount, category: t.category, received_at: t.date, memo: "입금 내역 사진으로 기록", from_photo: true }),
      });
      if (res.ok) return { task: t, outcome: "ok" };
      const data = await res.json().catch(() => ({}));
      return { task: t, outcome: res.status === 409 && data.duplicate ? "dup" : "fail" };
    } catch {
      return { task: t, outcome: "fail" };
    }
  };

  async function runTasks(tasks: Task[]): Promise<TaskResult[]> {
    const dues = tasks.filter((t): t is DuesTask => t.kind === "dues");
    const income = tasks.filter((t): t is IncomeTask => t.kind === "income");
    const out: TaskResult[] = [];
    // 그 달 회비 항목이 처음 만들어지는 경우를 피하려고 첫 건을 먼저 처리한 뒤 나머지를 한꺼번에 처리한다
    if (dues.length > 0) {
      out.push(await postDues(dues[0]));
      out.push(...(await Promise.all(dues.slice(1).map(postDues))));
    }
    out.push(...(await Promise.all(income.map(postIncome))));
    return out;
  }

  async function apply() {
    if (!result || busy) return;
    const tasks = buildTasks();
    if (tasks.length === 0) return;
    setBusy("apply");
    setError("");
    const results = await runTasks(tasks);
    const handled = new Set(tasks.map(t => t.key));
    setReport({
      results,
      leftovers: {
        skipped: result.matches.filter(m => !m.alreadyPaid && !handled.has(`m:${m.member_id}`)).map(m => ({ name: m.name, total: m.total })),
        alreadyPaid: result.matches.filter(m => m.alreadyPaid).map(m => m.name),
        noDeposit: result.noDeposit.map(m => m.name),
        unmatched: result.unmatched.filter((_, i) => !handled.has(`u:${i}`)),
        otherMonth: result.otherMonth.length,
      },
    });
    setBusy(null);
    onApplied();
  }

  // 실패한 것만 다시 시도
  async function retryFailed() {
    if (!report || busy) return;
    const failed = report.results.filter(r => r.outcome === "fail").map(r => r.task);
    if (failed.length === 0) return;
    setBusy("apply");
    const again = await runTasks(failed);
    const byKey = new Map(again.map(r => [r.task.key, r]));
    setReport({ ...report, results: report.results.map(r => byKey.get(r.task.key) ?? r) });
    setBusy(null);
    onApplied();
  }

  const tasksNow = buildTasks();
  const hasEmptyTitle = tasksNow.some(t => t.kind === "income" && !t.title);

  const selectable = result?.matches.filter(m => !m.alreadyPaid) ?? [];
  const alreadyPaid = result?.matches.filter(m => m.alreadyPaid) ?? [];
  const dateOf = (d: Deposit) => (d.month ? `${d.month}/${d.day ?? "?"}` : "");

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="입금 내역 사진으로 회비 확인"
        className="bg-gray-900 border border-white/10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
          <h2 className="text-base font-black text-white flex items-center gap-2"><Camera size={16} /> 입금 내역으로 회비 확인</h2>
          <button onClick={onClose} aria-label="닫기" className="text-gray-500 hover:text-white p-1"><X size={18} /></button>
        </div>

        <div className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] overflow-y-auto space-y-3">
          <p className="text-xs text-gray-500 leading-relaxed">
            {monthNum}월 회비 기준이에요. 통장 입금 내역 화면을 캡처해서 올리면, 입금자 이름과 금액을 팀원·설정한 회비와 비교해 줘요. 사진은 저장하지 않아요.
          </p>

          {!result && (
            <>
              <div
                className="border border-dashed border-white/15 rounded-xl p-4 text-center cursor-pointer hover:border-emerald-500/40 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus size={24} className="mx-auto mb-1.5 text-gray-500" />
                <p className="text-sm text-gray-300 font-medium">사진 선택 또는 붙여넣기 (Ctrl+V)</p>
                <p className="text-[11px] text-gray-600 mt-1">한 화면에 다 안 담기면 나눠서 여러 장(최대 {MAX_IMAGES}장) 올려도 돼요. 겹치는 줄은 한 번만 세요.</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={e => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }}
                />
              </div>

              {shots.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {shots.map(s => (
                    <div key={s.id} className="relative w-16 h-24 rounded-lg overflow-hidden border border-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.url} alt="올린 입금 내역 사진" className="w-full h-full object-cover" />
                      <button
                        onClick={() => setShots(prev => prev.filter(x => x.id !== s.id))}
                        aria-label="사진 지우기"
                        className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                      ><X size={12} /></button>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={analyze}
                disabled={shots.length === 0 || busy !== null}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black text-sm font-bold"
              >
                {busy === "read" ? "사진 읽는 중… (몇 초 걸려요)" : "AI로 읽어서 비교하기"}
              </button>
            </>
          )}

          {result && !report && (
            <>
              <p className="text-xs text-gray-400">
                사진에서 {readCount}건을 읽었어요. <span className="text-amber-400">읽기 실수가 있을 수 있으니 확인하고 처리하세요.</span>
              </p>

              {selectable.length > 0 && (
                <section>
                  <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1.5">입금 확인 · {selectable.length}명</p>
                  <div className="bg-gray-950/60 rounded-xl border border-white/5 divide-y divide-white/5">
                    {selectable.map(m => {
                      const key = `m:${m.member_id}`;
                      const a = actionOf(key);
                      const simple = m.amountResult === "ok" && m.nameMatch === "exact"; // 이름·금액이 정확히 맞는 보통 입금
                      const names = m.deposits.map(d => d.name);
                      return (
                        <div key={m.member_id} className="px-3 py-2.5">
                          <div className="flex items-start gap-3">
                            {simple && (
                              <input type="checkbox" checked={a === "dues"} onChange={() => setAction(key, a === "dues" ? "skip" : "dues")} className="mt-1 accent-emerald-500" aria-label={`${m.name} 회비로 처리`} />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-bold text-white">{m.name}</span>
                                {m.amountResult === "ok" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">금액 일치</span>}
                                {m.amountResult === "over" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">+{fmt(m.total - m.expected)} 더 냄</span>}
                                {m.amountResult === "short" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/15 text-red-300">{fmt(m.expected - m.total)} 부족</span>}
                                {m.amountResult === "no_expected" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-500/20 text-gray-300">설정 금액 없음</span>}
                                {m.nameMatch === "similar" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">이름이 비슷해요</span>}
                              </div>
                              <p className="text-[11px] text-gray-500 mt-0.5">
                                입금 {fmt(m.total)} / 설정 {m.expected > 0 ? fmt(m.expected) : "-"} · {m.deposits.map(d => `${d.name}${dateOf(d) ? ` (${dateOf(d)})` : ""}`).join(", ")}
                              </p>
                            </div>
                          </div>
                          {!simple && (
                            <>
                              <ActionPicker value={a} onChange={v => setAction(key, v)} duesLabel="회비로 처리" />
                              {a === "dues" && m.expected > 0 && m.total !== m.expected && (
                                <p className="text-[11px] text-sky-300/80 mt-1">입금 {fmt(m.total)} 중 설정 금액 {fmt(m.expected)}만 {monthNum}월 회비로 기록돼요. 나머지는 어디에도 기록되지 않아요.</p>
                              )}
                              {a === "dues" && m.expected <= 0 && (
                                <p className="text-[11px] text-amber-300/80 mt-1">설정 금액이 없어서 0원으로 기록돼요.</p>
                              )}
                              {a === "income" && (
                                <IncomeFields
                                  amount={m.total}
                                  form={formOf(key)}
                                  defaultTitle={defaultIncomeTitle(names, formOf(key).category)}
                                  defaultDate={depositDate(m.deposits[m.deposits.length - 1], month)}
                                  onChange={patch => patchForm(key, patch)}
                                />
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-gray-600 mt-1.5">금액이 설정 금액과 다른 입금은 처음엔 "처리 안 함"이에요. 회비인지, 유니폼비·환불 같은 기타 수입인지 직접 골라 주세요.</p>
                </section>
              )}

              {alreadyPaid.length > 0 && (
                <section>
                  <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1">이미 납부 처리됨 · {alreadyPaid.length}명</p>
                  <p className="text-xs text-gray-500">{alreadyPaid.map(m => m.name).join(", ")}</p>
                </section>
              )}

              {result.unmatched.length > 0 && (
                <section>
                  <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1.5">누구인지 못 찾은 입금 · {result.unmatched.length}건</p>
                  <div className="bg-gray-950/60 rounded-xl border border-white/5 divide-y divide-white/5">
                    {result.unmatched.map((d, i) => {
                      const key = `u:${i}`;
                      const a = actionOf(key);
                      return (
                        <div key={key} className="px-3 py-2.5">
                          <p className="text-sm text-gray-200">{d.name} · {fmt(d.amount)}{dateOf(d) ? ` · ${dateOf(d)}` : ""}</p>
                          <ActionPicker value={a} onChange={v => setAction(key, v)} />
                          {a === "income" && (
                            <IncomeFields
                              amount={d.amount}
                              form={formOf(key)}
                              defaultTitle={defaultIncomeTitle([d.name], formOf(key).category)}
                              defaultDate={depositDate(d, month)}
                              onChange={patch => patchForm(key, patch)}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-gray-600 mt-1">이름이 팀원과 다르거나 같은 이름이 여러 명이에요. 상대 팀이 보낸 구장비 같은 건 기타 수입으로 기록하고, 팀원 회비면 납부 현황에서 직접 체크해 주세요.</p>
                </section>
              )}

              {result.noDeposit.length > 0 && (
                <section>
                  <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1">입금이 안 보이는 팀원 · {result.noDeposit.length}명</p>
                  <p className="text-xs text-gray-500">{result.noDeposit.map(m => m.name).join(", ")}</p>
                </section>
              )}

              {(result.otherMonth.length > 0 || result.skipped > 0) && (
                <p className="text-[11px] text-gray-600">
                  {result.otherMonth.length > 0 && `${monthNum}월이 아닌 입금 ${result.otherMonth.length}건은 뺐어요. `}
                  {result.skipped > 0 && `출금이거나 구분이 안 되는 ${result.skipped}건도 뺐어요.`}
                </p>
              )}

              {result.matches.length === 0 && result.unmatched.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-3">팀원과 맞는 입금을 찾지 못했어요. 사진이 선명한지, {monthNum}월 내역인지 확인해 주세요.</p>
              )}

              <div className="flex gap-2 pt-1">
                <button onClick={() => { setResult(null); setActions({}); setIncForms({}); }} className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium">다시 올리기</button>
                <button
                  onClick={apply}
                  disabled={tasksNow.length === 0 || hasEmptyTitle || busy !== null}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black text-sm font-bold flex items-center justify-center gap-1.5"
                >
                  <Check size={15} strokeWidth={2.5} /> {busy === "apply" ? "처리 중…" : `선택한 ${tasksNow.length}건 처리`}
                </button>
              </div>
              {hasEmptyTitle && <p className="text-[11px] text-red-400">기타 수입의 제목을 비워 둘 수 없어요.</p>}
            </>
          )}

          {report && <ReportView report={report} monthNum={monthNum} busy={busy !== null} onRetry={retryFailed} onClose={onClose} />}

          {error && <p className="text-xs text-red-400">{error}</p>}
        </div>
      </div>
      {consentModal}
    </div>
  );
}

const ACTION_BUTTONS: { value: PhotoAction; label: string }[] = [
  { value: "dues", label: "회비로 처리" },
  { value: "income", label: "기타 수입으로 기록" },
  { value: "skip", label: "처리 안 함" },
];

/** 줄마다 "회비로 처리 / 기타 수입으로 기록 / 처리 안 함" 중 하나를 고르는 버튼 (회비 버튼은 못 찾은 입금에는 없다) */
function ActionPicker({ value, onChange, duesLabel }: { value: PhotoAction; onChange: (v: PhotoAction) => void; duesLabel?: string }) {
  return (
    <div className="flex gap-1.5 mt-2" role="radiogroup">
      {ACTION_BUTTONS.filter(b => b.value !== "dues" || duesLabel).map(b => (
        <button
          key={b.value}
          type="button"
          role="radio"
          aria-checked={value === b.value}
          onClick={() => onChange(b.value)}
          className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
            value === b.value
              ? b.value === "skip" ? "bg-gray-700 text-gray-200 border-gray-500" : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
              : "bg-gray-800 text-gray-500 border-white/10 hover:border-white/20"
          }`}
        >
          {b.value === "dues" ? duesLabel : b.label}
        </button>
      ))}
    </div>
  );
}

/** 기타 수입으로 기록할 때 종류·제목·날짜를 정하는 칸 */
function IncomeFields({ amount, form, defaultTitle, defaultDate, onChange }: {
  amount: number;
  form: IncomeForm;
  defaultTitle: string;
  defaultDate: string;
  onChange: (patch: Partial<IncomeForm>) => void;
}) {
  return (
    <div className="mt-2 space-y-1.5 bg-white/[0.03] rounded-lg p-2">
      <div className="flex flex-wrap gap-1">
        {PHOTO_INCOME_CATEGORIES.map(c => (
          <button
            key={c}
            type="button"
            onClick={() => onChange({ category: c })}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${form.category === c ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" : "bg-gray-800 text-gray-500 border-white/10"}`}
          >{c}</button>
        ))}
      </div>
      <input
        value={form.title ?? defaultTitle}
        onChange={e => onChange({ title: e.target.value })}
        maxLength={60}
        aria-label="수입 제목"
        className="w-full bg-gray-800 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/50"
      />
      <div className="flex items-center gap-2">
        <input
          type="date"
          value={form.date ?? defaultDate}
          onChange={e => onChange({ date: e.target.value })}
          aria-label="받은 날짜"
          className="flex-1 bg-gray-800 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/50"
        />
        <span className="text-xs text-gray-400 font-semibold">{fmt(amount)}</span>
      </div>
    </div>
  );
}

/** 처리가 끝난 뒤 누가 어떻게 처리됐는지 보여주는 요약 — 총무가 제대로 들어갔는지 확인하는 용도 */
function ReportView({ report, monthNum, busy, onRetry, onClose }: {
  report: Report;
  monthNum: number;
  busy: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const dues = report.results.filter((r): r is { task: DuesTask; outcome: Outcome } => r.task.kind === "dues");
  const income = report.results.filter((r): r is { task: IncomeTask; outcome: Outcome } => r.task.kind === "income");
  const duesOk = dues.filter(r => r.outcome === "ok");
  const incomeOk = income.filter(r => r.outcome === "ok");
  const dup = income.filter(r => r.outcome === "dup");
  const failed = report.results.filter(r => r.outcome === "fail");
  const L = report.leftovers;

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-white">
        회비 {duesOk.length}명 · 기타 수입 {incomeOk.length}건 처리했어요{failed.length > 0 && <span className="text-red-400"> · 실패 {failed.length}건</span>}
      </p>

      {duesOk.length > 0 && (
        <section>
          <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1">{monthNum}월 회비 납부 처리됨 · {duesOk.length}명</p>
          <ul className="text-xs text-gray-300 space-y-0.5">
            {duesOk.map(r => (
              <li key={r.task.key}>
                <span className="font-semibold text-white">{r.task.label}</span> · {fmt(r.task.recorded)} 기록
                {r.task.deposited !== r.task.recorded && <span className="text-sky-300"> (입금은 {fmt(r.task.deposited)})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {incomeOk.length > 0 && (
        <section>
          <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1">기타 수입으로 기록됨 · {incomeOk.length}건</p>
          <ul className="text-xs text-gray-300 space-y-0.5">
            {incomeOk.map(r => <li key={r.task.key}>[{r.task.category}] <span className="font-semibold text-white">{r.task.title}</span> · {fmt(r.task.amount)} · {r.task.date}</li>)}
          </ul>
        </section>
      )}

      {dup.length > 0 && (
        <section>
          <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold mb-1">이미 기록돼 있어서 건너뜀 · {dup.length}건</p>
          <ul className="text-xs text-gray-500 space-y-0.5">
            {dup.map(r => <li key={r.task.key}>{r.task.title} · {fmt(r.task.amount)} · {r.task.date}</li>)}
          </ul>
        </section>
      )}

      {failed.length > 0 && (
        <section className="bg-red-500/10 border border-red-500/20 rounded-xl p-3">
          <p className="text-[10px] text-red-300 uppercase tracking-widest font-semibold mb-1">처리 못 함 · {failed.length}건</p>
          <ul className="text-xs text-red-200 space-y-0.5">
            {failed.map(r => <li key={r.task.key}>{r.task.label}{r.task.kind === "income" ? ` (기타 수입 ${fmt(r.task.amount)})` : " (회비)"}</li>)}
          </ul>
          <button onClick={onRetry} disabled={busy} className="mt-2 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 text-xs font-bold disabled:opacity-40">
            {busy ? "다시 시도 중…" : "실패한 것만 다시 시도"}
          </button>
        </section>
      )}

      {(L.skipped.length > 0 || L.unmatched.length > 0 || L.alreadyPaid.length > 0 || L.noDeposit.length > 0 || L.otherMonth > 0) && (
        <section className="border-t border-white/5 pt-2 space-y-1.5">
          <p className="text-[10px] text-gray-600 uppercase tracking-widest font-semibold">처리하지 않은 것</p>
          {L.skipped.length > 0 && <p className="text-xs text-gray-500">처리 안 함으로 둔 입금: {L.skipped.map(x => `${x.name} ${fmt(x.total)}`).join(", ")}</p>}
          {L.unmatched.length > 0 && <p className="text-xs text-gray-500">누구인지 못 찾은 입금: {L.unmatched.map(d => `${d.name} ${fmt(d.amount)}`).join(", ")}</p>}
          {L.alreadyPaid.length > 0 && <p className="text-xs text-gray-500">이미 납부 처리돼 있던 사람: {L.alreadyPaid.join(", ")}</p>}
          {L.noDeposit.length > 0 && <p className="text-xs text-gray-500">입금이 안 보이는 팀원: {L.noDeposit.join(", ")}</p>}
          {L.otherMonth > 0 && <p className="text-xs text-gray-500">{monthNum}월이 아닌 입금 {L.otherMonth}건은 뺐어요.</p>}
        </section>
      )}

      <button onClick={onClose} className="w-full py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm font-bold">닫기</button>
    </div>
  );
}
