"use client";

import Link from "next/link";
import { useNativeApp } from "@/lib/useNativeApp";
import InstallPrompt from "@/components/InstallPrompt";

export type ShareKind = "assign" | "tactics" | "attendees" | "feedback" | "scrimmage";

// 공유 종류마다 "이 화면을 만든 기능"을 한 줄로 소개
const BLURB: Record<ShareKind, string> = {
  assign: "포지션 배정을 쿼터별로 만들고, 이렇게 링크로 공유할 수 있어요.",
  tactics: "전술판을 그려서 재생해 보고, 팀원에게 링크로 공유할 수 있어요.",
  attendees: "경기 참가 인원을 모으고, 한눈에 정리해서 공유할 수 있어요.",
  feedback: "경기가 끝나면 팀원 피드백을 모아서 볼 수 있어요.",
  scrimmage: "내전 팀을 나누고 결과를 기록해서 공유할 수 있어요.",
};

const FEATURES = ["포지션 배정", "경기 기록", "회비 관리", "투표"];

/**
 * 공유 링크로 들어온 사람에게 "우리 팀도 써 보세요" 안내를 보여준다.
 * 이미지 저장(캡쳐) 영역 바깥에 둘 것. 앱 안에서는 이미 쓰는 사람이라 그리지 않는다.
 * 유입 구분을 위해 링크에 utm 표시를 붙인다(개인정보 없음).
 */
export default function ShareSignupCta({ kind }: { kind: ShareKind }) {
  const { ready, native } = useNativeApp();
  if (!ready || native) return null;

  return (
    <section className="rounded-2xl border border-white/10 bg-gray-900/70 p-4 text-center">
      <p className="text-[11px] font-bold text-emerald-400">스포츠팀매니저 SPM</p>
      <p className="mt-1 text-base font-bold text-white">우리 팀도 이렇게 관리해 보세요</p>
      <p className="mt-1.5 text-xs leading-relaxed text-gray-400">{BLURB[kind]}</p>
      <ul className="mt-2.5 flex flex-wrap justify-center gap-1.5">
        {FEATURES.map(f => (
          <li key={f} className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-gray-300">{f}</li>
        ))}
      </ul>
      <Link
        href={`/?utm_source=share&utm_medium=${kind}`}
        className="mt-3.5 block rounded-xl bg-emerald-500 hover:bg-emerald-400 py-3 text-sm font-bold text-black transition-colors"
      >
        무료로 시작하기
      </Link>
      <div className="mt-2.5">
        <InstallPrompt bare message="" />
      </div>
    </section>
  );
}
