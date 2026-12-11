"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, PenTool, Check } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import ScrimmageSelect from "@/components/ScrimmageSelect";
import { FORMATIONS } from "@/lib/formations";
import { assignmentToTokens, boardFormationName, type ImportableAssignment } from "@/lib/assignmentImport";
import { TEMPLATES, TEMPLATE_CATEGORIES, STYLE_DISCLAIMER, instantiateTemplate, type TacticsTemplate } from "@/lib/tacticsTemplates";

interface AssignmentItem extends ImportableAssignment {
  id: string;
  session_name: string;
  matches?: { title: string; match_date: string } | null;
}

interface TacticsBoard {
  id: string;
  title: string;
  formation_name: string;
  view?: string;
  published: boolean;
  created_at: string;
  updated_at: string;
}

const SOCCER_FORMATION_NAMES = Object.keys(FORMATIONS).filter(k => FORMATIONS[k].type === "soccer");

export default function TacticsListPage() {
  const router = useRouter();
  const [boards, setBoards] = useState<TacticsBoard[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [formationName, setFormationName] = useState("4-3-3");
  const [creating, setCreating] = useState(false);
  // 만들기 창 단계: 고르기 → (빈 전술판 | 템플릿 목록 → 이름 확인)
  const [step, setStep] = useState<"choose" | "blank" | "template" | "templateTitle" | "assign">("choose");
  const [assignList, setAssignList] = useState<AssignmentItem[] | null>(null);
  const [category, setCategory] = useState<TacticsTemplate["category"]>(TEMPLATE_CATEGORIES[0].key);
  const [pickedTemplate, setPickedTemplate] = useState<TacticsTemplate | null>(null);
  const [customNames, setCustomNames] = useState<Record<string, string>>({});

  useEffect(() => {
    load();
    fetch("/api/formations")
      .then(res => (res.ok ? res.json() : []))
      .then((list: { id: string; name: string }[]) => setCustomNames(Object.fromEntries((Array.isArray(list) ? list : []).map(f => [f.id, f.name]))));
  }, []);

  async function load() {
    const res = await fetch("/api/tactics");
    if (res.ok) setBoards(await res.json());
    setLoading(false);
  }

  async function createBoard() {
    if (!title.trim()) return;
    setCreating(true);
    const res = await fetch("/api/tactics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        formation_name: formationName,
        tokens: FORMATIONS[formationName].slots.map(s => ({ id: s.id, x: s.x, y: s.y, team: "us", label: s.label, pos: s.label })),
        arrows: [],
      }),
    });
    setCreating(false);
    if (res.ok) {
      const board = await res.json();
      router.push(`/tactics/${board.id}`);
    }
  }

  async function openAssignStep() {
    setStep("assign");
    if (assignList) return;
    const res = await fetch("/api/assignments?all=true");
    setAssignList(res.ok ? await res.json() : []);
  }

  // 포지션 배정을 그대로 전술판으로: 우리 팀 11명 자리와 배정된 선수 이름을 가져온다
  async function createFromAssignment(item: AssignmentItem) {
    if (creating) return;
    setCreating(true);
    const res = await fetch("/api/tactics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `${item.matches?.title ?? "독립 세션"} · ${item.session_name}`,
        formation_name: boardFormationName(item, n => !!FORMATIONS[n]),
        tokens: assignmentToTokens(item),
        arrows: [],
      }),
    });
    setCreating(false);
    if (res.ok) {
      const board = await res.json();
      router.push(`/tactics/${board.id}`);
    }
  }

  function openCreate() {
    setTitle("");
    setStep("choose");
    setPickedTemplate(null);
    setShowCreate(true);
  }

  async function createFromTemplate() {
    if (!pickedTemplate || !title.trim() || creating) return;
    setCreating(true);
    const { tokens, arrows } = instantiateTemplate(pickedTemplate);
    const res = await fetch("/api/tactics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, formation_name: pickedTemplate.title, view: pickedTemplate.view, tokens, arrows }),
    });
    setCreating(false);
    if (res.ok) {
      const board = await res.json();
      router.push(`/tactics/${board.id}`);
    }
  }

  return (
    <AppLayout title="전술판">
      <div className="max-w-lg mx-auto px-3 py-4 space-y-4">
        <button
          onClick={openCreate}
          className="w-full flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-3 rounded-xl transition-colors"
        >
          <Plus size={16} /> 새 전술판 만들기
        </button>

        {loading ? (
          <div className="flex justify-center py-10">
            <div className="w-6 h-6 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : boards.length === 0 ? (
          <div className="text-center py-14 bg-gray-900 border border-white/5 rounded-lg">
            <PenTool size={28} strokeWidth={1.5} className="opacity-30 mx-auto mb-3" />
            <p className="text-sm text-gray-500">아직 만든 전술판이 없어요</p>
          </div>
        ) : (
          <div className="bg-gray-900 border border-white/5 rounded-lg overflow-hidden">
            {boards.map((b, i) => (
              <button
                key={b.id}
                onClick={() => router.push(`/tactics/${b.id}`)}
                className={`w-full text-left flex items-center justify-between px-4 py-3 hover:bg-white/[0.03] transition-colors ${i < boards.length - 1 ? "border-b border-white/[0.03]" : ""}`}
              >
                <div>
                  <p className="text-sm font-bold text-white flex items-center gap-1.5">
                    {b.title}
                    {b.published && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-full">
                        <Check size={9} /> 게시됨
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-gray-600 mt-0.5">{customNames[b.formation_name] ?? b.formation_name}{b.view === "half" ? " · 반코트" : ""}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4" onClick={() => setShowCreate(false)}>
          <div className="bg-gray-900 border border-white/10 rounded-2xl p-5 w-full max-w-sm max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h2 className="text-base font-bold text-white mb-4">새 전술판 만들기</h2>

            {step === "choose" && (
              <div className="space-y-2">
                <button onClick={() => setStep("template")} className="w-full text-left bg-gray-800 hover:bg-gray-800/70 border border-white/10 rounded-xl px-4 py-3 transition-colors">
                  <p className="text-sm font-bold text-white">템플릿으로 시작</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">코너킥·역습·압박·빌드업처럼 미리 짜 둔 전술에서 시작해 우리 팀에 맞게 고쳐요</p>
                </button>
                <button onClick={openAssignStep} className="w-full text-left bg-gray-800 hover:bg-gray-800/70 border border-white/10 rounded-xl px-4 py-3 transition-colors">
                  <p className="text-sm font-bold text-white">포지션 배정에서 시작</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">이미 짠 경기 배정을 그대로 가져와요. 포메이션과 선수 이름이 채워진 채로 시작해요</p>
                </button>
                <button onClick={() => setStep("blank")} className="w-full text-left bg-gray-800 hover:bg-gray-800/70 border border-white/10 rounded-xl px-4 py-3 transition-colors">
                  <p className="text-sm font-bold text-white">빈 전술판</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">포메이션만 고르고 직접 그려요</p>
                </button>
              </div>
            )}

            {step === "assign" && (
              <div>
                <button onClick={() => setStep("choose")} className="text-xs text-gray-500 hover:text-white mb-3">← 뒤로</button>
                {assignList === null ? (
                  <div className="flex justify-center py-8">
                    <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : assignList.length === 0 ? (
                  <p className="text-sm text-gray-600 text-center py-8">불러올 포지션 배정이 없어요</p>
                ) : (
                  <div className="space-y-1.5">
                    {assignList.map(item => (
                      <button
                        key={item.id}
                        onClick={() => createFromAssignment(item)}
                        disabled={creating}
                        className="w-full text-left bg-gray-800 hover:bg-gray-800/70 disabled:opacity-50 border border-white/5 rounded-xl px-3 py-2.5 transition-colors"
                      >
                        <p className="text-sm font-bold text-white">{item.matches?.title ?? "독립 세션"} · {item.session_name}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          {item.formation_name}{item.matches?.match_date ? ` · ${item.matches.match_date}` : ""}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-[10px] text-gray-600 mt-3">고른 배정으로 전술판을 바로 만들어요. 이름은 만든 뒤에 바꿀 수 있어요.</p>
              </div>
            )}

            {step === "template" && (
              <div>
                <button onClick={() => setStep("choose")} className="text-xs text-gray-500 hover:text-white mb-3">← 뒤로</button>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {TEMPLATE_CATEGORIES.filter(c => TEMPLATES.some(t => t.category === c.key)).map(c => (
                    <button
                      key={c.key}
                      onClick={() => setCategory(c.key)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors ${category === c.key ? "bg-white/15 text-white" : "bg-gray-800 text-gray-500 hover:text-gray-300"}`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {TEMPLATES.filter(t => t.category === category).map(t => (
                    <button
                      key={t.id}
                      onClick={() => { setPickedTemplate(t); setTitle(t.title); setStep("templateTitle"); }}
                      className="w-full text-left bg-gray-800 hover:bg-gray-800/70 border border-white/10 rounded-xl px-4 py-3 transition-colors"
                    >
                      <p className="text-sm font-bold text-white">{t.title}{t.view === "half" && <span className="ml-1.5 text-[10px] font-bold text-emerald-400">반코트</span>}</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">{t.summary}</p>
                      {t.styleNote && <p className="text-[10px] text-gray-600 mt-1">{t.styleNote}</p>}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-gray-600 mt-3">템플릿은 {STYLE_DISCLAIMER}. 만든 뒤 자유롭게 고칠 수 있어요.</p>
              </div>
            )}

            {step === "templateTitle" && pickedTemplate && (
              <div>
                <button onClick={() => setStep("template")} className="text-xs text-gray-500 hover:text-white mb-3">← 뒤로</button>
                <p className="text-sm font-bold text-white mb-0.5">{pickedTemplate.title}</p>
                <p className="text-[11px] text-gray-400 mb-3">{pickedTemplate.summary}</p>
                <label className="text-xs text-gray-500 mb-1 block">이름</label>
                <input
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full bg-gray-800 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-600"
                />
                <button
                  onClick={createFromTemplate}
                  disabled={!title.trim() || creating}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black py-3 rounded-xl font-bold transition-colors"
                >
                  {creating ? "만드는 중..." : "만들기"}
                </button>
              </div>
            )}

            {step === "blank" && (
              <div>
                <button onClick={() => setStep("choose")} className="text-xs text-gray-500 hover:text-white mb-3">← 뒤로</button>
                <label className="text-xs text-gray-500 mb-1 block">이름</label>
                <input
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="예: 코너킥 전술, 역습 패턴"
                  className="w-full bg-gray-800 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-600"
                />
                <label className="text-xs text-gray-500 mb-1 block">포메이션</label>
                <div className="mb-4">
                  <ScrimmageSelect
                    value={formationName}
                    onChange={setFormationName}
                    placeholder="포메이션 선택"
                    options={SOCCER_FORMATION_NAMES.map(name => ({ value: name, label: name }))}
                  />
                </div>
                <button
                  onClick={createBoard}
                  disabled={!title.trim() || creating}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black py-3 rounded-xl font-bold transition-colors"
                >
                  {creating ? "만드는 중..." : "만들기"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
