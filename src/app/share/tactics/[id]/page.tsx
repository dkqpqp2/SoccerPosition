"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Play, RotateCcw, PenTool } from "lucide-react";
import TacticsPitch from "@/components/lounge/TacticsPitch";
import { PITCH_ASPECT, PRESS_LABELS, type PublicBoard } from "@/lib/tacticsBoard";
import { buildPlaybackSteps, playbackTotalMs, positionsAt, stepCaption, stepIndexAt, type PlaybackStep, type Positions } from "@/lib/tacticsPlayback";
import ShareSignupCta from "@/components/ShareSignupCta";

// 로그인 없이 보는 공유 전술판 (읽기 전용). 게시된 전술판만 열린다.
export default function ShareTacticsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [board, setBoard] = useState<PublicBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [positions, setPositions] = useState<Positions | null>(null);
  const [stepIdx, setStepIdx] = useState<number | null>(null);
  const stepsRef = useRef<PlaybackStep[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    fetch(`/api/share/tactics/${id}`)
      .then(res => { if (!res.ok) { setNotFound(true); return null; } return res.json(); })
      .then(data => { if (data) setBoard(data); })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (notFound || !board) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="text-center">
        <PenTool size={40} strokeWidth={1.5} className="opacity-30 mx-auto mb-4" />
        <p className="text-lg font-bold text-white">공유된 전술판을 찾을 수 없어요</p>
        <p className="text-sm text-gray-500 mt-2">링크가 잘못됐거나 공유가 중단된 전술판이에요</p>
      </div>
    </div>
  );

  const isHalf = board.view === "half";
  const hasCaptions = stepsRef.current.some(s => stepCaption(s));

  function startPlayback() {
    if (playing || !board) return;
    const steps = buildPlaybackSteps(board.tokens, board.arrows, PITCH_ASPECT[board.view], board.view === "half" ? "none" : board.press_level);
    if (steps.length === 0) return;
    stepsRef.current = steps;
    const total = playbackTotalMs(steps);
    setPlaying(true);
    const t0 = performance.now();
    const frame = (now: number) => {
      const elapsed = now - t0;
      setPositions(positionsAt(steps, board.tokens, elapsed));
      setStepIdx(stepIndexAt(steps, elapsed));
      if (elapsed >= total) {
        setPlaying(false);
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(frame);
    };
    rafRef.current = requestAnimationFrame(frame);
  }

  function resetPlayback() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setPlaying(false);
    setPositions(null);
    setStepIdx(null);
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <div className="max-w-lg mx-auto px-3 pt-4">
        <button
          onClick={() => router.push("/")}
          className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-white transition-colors bg-gray-900 border border-white/5 px-3 py-1.5 rounded-xl"
        >
          ← 홈으로
        </button>
      </div>

      <div className="max-w-lg mx-auto px-3 py-4 space-y-4">
        <div>
          <h1 className="text-lg font-bold text-white">{board.title || "전술판"}</h1>
          <p className="text-xs text-gray-500 mt-1">
            {board.formation_name}
            {isHalf ? " · 반코트" : ""}
            {!isHalf && board.press_level !== "none" ? ` · 상대 압박 ${PRESS_LABELS[board.press_level]}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={startPlayback}
            disabled={playing}
            className="flex items-center gap-1.5 text-sm font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black px-4 py-2 rounded-xl transition-colors"
          >
            <Play size={14} /> {positions ? "다시 재생" : "재생"}
          </button>
          {positions && !playing && (
            <button
              onClick={resetPlayback}
              className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white bg-gray-900 border border-white/10 px-3 py-2 rounded-xl transition-colors"
            >
              <RotateCcw size={14} /> 처음 위치로
            </button>
          )}
        </div>

        <div className="relative w-full" style={{ paddingBottom: isHalf ? "80%" : "140%" }}>
          <div className="absolute inset-0">
            <TacticsPitch tokens={board.tokens} arrows={board.arrows} view={board.view} positions={positions} />
          </div>
        </div>

        {/* 재생 중 단계 설명 띠 — 설명이 있는 전술판에서만, 높이를 고정해 화면이 흔들리지 않게 */}
        {hasCaptions && stepIdx !== null && (
          <div className="min-h-[3rem] flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
            <span className="shrink-0 w-6 h-6 rounded-full bg-emerald-500 text-black text-xs font-black flex items-center justify-center">{stepIdx + 1}</span>
            <p className="text-sm text-emerald-50 font-medium">{stepCaption(stepsRef.current[stepIdx] ?? { moves: [], durationMs: 0 }) || <span className="text-gray-600">&nbsp;</span>}</p>
          </div>
        )}

        {board.description.trim() && (
          <div className="space-y-2 bg-gray-900/60 border border-white/10 rounded-xl p-3">
            <p className="text-xs text-gray-400 font-bold">전술 설명</p>
            <p className="text-sm text-gray-200 whitespace-pre-wrap">{board.description}</p>
          </div>
        )}

        <ShareSignupCta kind="tactics" />

        <p className="flex items-center justify-center gap-1 text-gray-700 text-xs pt-2 pb-2"><PenTool size={12} /> Sports Position Management</p>
      </div>
    </div>
  );
}
