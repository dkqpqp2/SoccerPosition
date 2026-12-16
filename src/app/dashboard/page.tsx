"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import {
  Wallet, Home, Handshake, Users, Link2, Calendar, Check,
  X, HelpCircle, Target, FileText, MessageCircle, User, Zap, Star, Swords, ChevronDown,
  type LucideIcon,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import PickerSelect from "@/components/PickerSelect";
import LoungeHomeCard from "@/components/lounge/LoungeHomeCard";
import OnboardingChecklist from "@/components/OnboardingChecklist";
import { isRoleFull } from "@/lib/roleLimits";
import SportPicker from "@/components/SportPicker";
import ImportMembersDialog from "@/components/members/ImportMembersDialog";
import { SPORT_OPTIONS, type Sport } from "@/lib/sports";
import { reportInviteEvent } from "@/lib/inviteEventClient";
import type { HeadToHead } from "@/lib/headToHead";

type TeamRole = "owner" | "manager" | "coach" | "president" | "member" | "treasurer";

interface TeamMember {
  role: TeamRole;
  joined_at: string;
  user_id: string;
  users: { id: string; name: string; email: string; image: string };
}

interface TeamInfo {
  id: string;
  name: string;
  invite_code: string;
  logo_url: string | null;
  my_role: TeamRole;
  is_owner: boolean;
  can_manage: boolean;
  lounge_enabled?: boolean;
  sport: Sport | null; // null = 아직 종목을 안 고른 새 팀
  members: TeamMember[];
}

interface MyTeamItem {
  id: string;
  name: string;
  color: string;
  role: TeamRole;
  sport: Sport | null;
  is_mine: boolean;
  is_active: boolean;
  is_default?: boolean; // 앱을 켤 때 먼저 보여줄 시작 팀
}

type RsvpStatus = "attending" | "absent" | "maybe";

interface Match {
  id: string;
  title: string;
  match_date: string;
  match_time: string | null;
  match_end_time: string | null;
  location: string | null;
  rsvp_counts?: { attending: number; absent: number; maybe: number };
  mercenary_count?: number;
  regular_member_count?: number;
  my_rsvp?: RsvpStatus | null;
  rsvp_roster?: Record<RsvpStatus, string[]>;
}

interface Assignment {
  id: string;
  session_name: string;
  result: Record<string, { id: string; name: string } | null>;
  formation_slots: { id: string; label: string; x: number; y: number }[];
  created_at: string;
}

interface MemberInfo {
  id: string;
  is_mercenary: boolean;
}

interface PlayerFeedback {
  name: string;
  feedback: string;
}

interface FeedbackData {
  team_feedback: string | null;
  player_feedbacks: PlayerFeedback[];
}

const ROLE_LABEL: Record<TeamRole, string> = {
  owner: "관리자",
  manager: "감독",
  coach: "코치",
  president: "회장",
  member: "팀원",
  treasurer: "총무",
};

// 관리자급(owner/manager/coach/president) vs 일반 팀원(member/treasurer) — CLAUDE.md 권한 체계와 동일한 2단계 구분
const ROLE_COLOR: Record<TeamRole, string> = {
  owner: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
  manager: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
  coach: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
  president: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
  member: "bg-white/10 text-gray-400 border border-white/10",
  treasurer: "bg-white/10 text-gray-400 border border-white/10",
};

export default function Dashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [team, setTeam] = useState<TeamInfo | null>(null);
  const [myTeams, setMyTeams] = useState<MyTeamItem[]>([]);
  const [startTeamSaving, setStartTeamSaving] = useState(false);
  const [startTeamError, setStartTeamError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [memberPage,  setMemberPage]  = useState(0);
  const PAGE_SIZE = 10;
  const [switching, setSwitching] = useState(false);

  const [upcomingMatch, setUpcomingMatch] = useState<Match | null>(null);
  const [rosterOpen, setRosterOpen] = useState<RsvpStatus | null>(null); // 참석/불참/미정 이름 명단을 펼친 칸
  const [h2h, setH2h] = useState<{ matchId: string; data: HeadToHead | null } | null>(null); // 지난 맞대결
  const [h2hOpen, setH2hOpen] = useState(false);
  const [rsvpSaving, setRsvpSaving] = useState(false);
  const [rsvpError, setRsvpError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [activeQuarter, setActiveQuarter] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  // 클론 포함 trackIndex: 0=마지막클론, 1~n=실제, n+1=첫번째클론
  const [trackIdx, setTrackIdx] = useState(1);
  const [isJumping, setIsJumping] = useState(false);
  const [mercenaryIds, setMercenaryIds] = useState<Set<string>>(new Set());
  // "시작하기" 체크리스트용: 등록된 경기 수와 포지션 배정 수 (경기 목록을 받기 전에는 null → 카드를 숨겨서 미완료로 깜빡이지 않게)
  const [matchStats, setMatchStats] = useState<{ matchCount: number; assignmentCount: number } | null>(null);

  const [recentFeedbackMatch, setRecentFeedbackMatch] = useState<Match | null>(null);
  const [recentFeedback, setRecentFeedback] = useState<FeedbackData | null>(null);
  const [feedbackLoaded, setFeedbackLoaded] = useState(false);

  const [myDuesStatus, setMyDuesStatus] = useState<{ paid: boolean | null; amount: number } | null>(null);

  // 슬라이더 터치/드래그
  const sliderRef = useRef<HTMLDivElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef<number>(0);
  // stale closure 방지용 ref — 항상 최신 trackIdx 값
  const trackIdxRef = useRef<number>(1);
  // 캐러셀 실제 너비 (ResizeObserver로 추적)
  const [carouselWidth, setCarouselWidth] = useState(0);

  // trackIdx + ref 동시 업데이트 헬퍼
  function updateTrackIdx(val: number) {
    trackIdxRef.current = val;
    setTrackIdx(val);
  }

  // 캐러셀 실제 너비를 ResizeObserver로 추적 (다른 페이지 갔다 와도 정확히 재계산)
  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setCarouselWidth(w);
    });
    ro.observe(el);
    // 초기값 즉시 설정
    if (el.clientWidth > 0) setCarouselWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [carouselRef.current]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
    if (status !== "authenticated") return;

    fetchTeam();
    fetchMyTeams();
    fetchMatchData();
    fetchMembers();
    fetchDuesStatus();

    // 30초마다 팀원 수 자동 갱신
    const interval = setInterval(() => {
      fetchTeam();
      fetchMyTeams();
    }, 30_000);

    // 탭 전환 후 돌아오면 즉시 갱신
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchTeam();
        fetchMyTeams();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchMembers() {
    const res = await fetch("/api/members");
    if (!res.ok) return;
    const data: MemberInfo[] = await res.json();
    setMercenaryIds(new Set(data.filter(m => m.is_mercenary).map(m => m.id)));
  }

  async function fetchDuesStatus() {
    const res = await fetch("/api/dues/my-status");
    if (!res.ok) return;
    setMyDuesStatus(await res.json());
  }

  const [showSportChange, setShowSportChange] = useState(false);
  const [showNewTeam, setShowNewTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [showImport, setShowImport] = useState(false); // 새 팀을 만든 직후, 다른 내 팀에서 팀원을 가져오도록 권한다

  // 종목별로 새 팀을 만든다. 만들어지면 그 팀으로 전환한다. 실패하면 SportPicker에 보여줄 오류 문구를 돌려준다
  async function createTeam(sport: Sport): Promise<string | null> {
    const res = await fetch("/api/team/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newTeamName, sport }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return typeof data?.error === "string" ? data.error : "팀을 만들지 못했어요.";
    setShowNewTeam(false);
    setNewTeamName("");
    await switchTeam(data.id);
    setShowImport(true); // 가져올 수 있는 다른 팀이 없으면 창이 조용히 닫힌다
    return null;
  }

  // 종목을 저장한다. 실패하면 SportPicker에 보여줄 오류 문구를 돌려준다
  async function saveSport(sport: Sport): Promise<string | null> {
    const res = await fetch("/api/team/sport", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sport }),
    });
    if (!res.ok) return (await res.json().catch(() => ({}))).error ?? "종목을 저장하지 못했어요.";
    setShowSportChange(false);
    window.dispatchEvent(new Event("teamSwitch")); // 사이드바 메뉴를 새 종목에 맞게 다시 불러온다
    await fetchTeam();
    return null;
  }

  async function fetchTeam() {
    const res = await fetch("/api/team");
    if (res.status === 403) {
      // 강퇴/탈퇴된 경우 → 페이지 새로고침으로 내 팀으로 전환
      // 전환 후에도 403이 반복되는 데이터 꼬임 상태 대비 — 한 세션에 한 번만 재시도
      if (sessionStorage.getItem("team403Reloaded")) return;
      sessionStorage.setItem("team403Reloaded", "1");
      window.location.reload();
      return;
    }
    sessionStorage.removeItem("team403Reloaded");
    if (res.ok) setTeam(await res.json());
  }

  async function fetchMyTeams() {
    const res = await fetch("/api/team/list");
    if (res.ok) setMyTeams(await res.json());
  }

  // 같은 상대와의 지난 맞대결 (없으면 카드를 안 보여준다)
  async function fetchHeadToHead(matchId: string) {
    try {
      const res = await fetch(`/api/matches/head-to-head?matchId=${encodeURIComponent(matchId)}`);
      if (!res.ok) return;
      const data: { head_to_head: HeadToHead | null } = await res.json();
      setH2h({ matchId, data: data.head_to_head });
    } catch {
      // 맞대결 카드만 못 띄우는 것 — 무시
    }
  }

  async function fetchMatchData() {
    const res = await fetch("/api/matches");
    if (!res.ok) return;
    const matches: (Match & { position_assignments: Assignment[] })[] = await res.json();
    setMatchStats({
      matchCount: matches.length,
      assignmentCount: matches.reduce((sum, m) => sum + (m.position_assignments?.length ?? 0), 0),
    });
    if (!matches.length) { setFeedbackLoaded(true); return; }

    const now = new Date();

    // 경기 종료 시간이 아직 안 지난 경기 중 가장 가까운 것
    const upcoming = matches
      .filter(m => {
        const [y, mo, d] = m.match_date.split("-").map(Number);
        if (m.match_end_time) {
          const [h, min] = m.match_end_time.split(":").map(Number);
          return now < new Date(y, mo - 1, d, h, min, 0);
        } else {
          // 종료 시간 없으면 경기 날짜 자정까지
          return now <= new Date(y, mo - 1, d, 23, 59, 59);
        }
      })
      .sort((a, b) => a.match_date.localeCompare(b.match_date))[0]
      ?? matches.sort((a, b) => b.match_date.localeCompare(a.match_date))[0]; // 없으면 가장 최근 과거 경기

    setUpcomingMatch(upcoming);
    setActiveQuarter(0);
    updateTrackIdx(1);
    fetchHeadToHead(upcoming.id); // 기다리지 않는다 — 실패해도 홈은 그대로

    const aRes = await fetch(`/api/assignments?matchId=${upcoming.id}`);
    if (aRes.ok) {
      const data: Assignment[] = await aRes.json();
      setAssignments(
        [...data].sort((a, b) => a.session_name.localeCompare(b.session_name, "ko"))
      );
    }

    // 가장 최근 종료된 경기의 피드백
    const pastMatch = matches
      .filter(m => {
        const [y, mo, d] = m.match_date.split("-").map(Number);
        if (m.match_end_time) {
          const [h, min] = m.match_end_time.split(":").map(Number);
          return now >= new Date(y, mo - 1, d, h, min, 0);
        } else {
          return now > new Date(y, mo - 1, d, 23, 59, 59);
        }
      })
      .sort((a, b) => b.match_date.localeCompare(a.match_date))[0];

    if (pastMatch) {
      setRecentFeedbackMatch(pastMatch);
      const fRes = await fetch(`/api/feedback?matchId=${pastMatch.id}`);
      if (fRes.ok) {
        const fData = await fRes.json();
        setRecentFeedback(fData.feedback ?? null);
      }
    }
    setFeedbackLoaded(true);
  }

  // 홈에서 바로 참석 여부 등록. 화면은 먼저 바꾸고(내 선택 + 인원수), 서버 저장이 실패하면 원래대로 되돌린다.
  async function handleRsvp(status: RsvpStatus) {
    const before = upcomingMatch;
    if (!before || rsvpSaving) return;
    const prev = before.my_rsvp ?? null;
    if (prev === status) return;

    const counts = { attending: 0, absent: 0, maybe: 0, ...before.rsvp_counts };
    if (prev) counts[prev] = Math.max(0, counts[prev] - 1);
    counts[status] += 1;

    setRsvpError(null);
    setRsvpSaving(true);
    setUpcomingMatch({ ...before, my_rsvp: status, rsvp_counts: counts });

    let ok = false;
    try {
      const res = await fetch("/api/matches/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ match_id: before.id, status }),
      });
      ok = res.ok;
    } catch {
      ok = false;
    }

    if (!ok) {
      setUpcomingMatch(cur => (cur && cur.id === before.id ? before : cur));
      setRsvpError("저장하지 못했어요. 잠시 후 다시 눌러 주세요.");
    } else {
      // 감독이 참가 인원에 직접 넣은 사람 등은 서버가 합산하므로, 저장 후 서버 기준 인원수로 맞춘다.
      try {
        const res = await fetch("/api/matches");
        if (res.ok) {
          const list: Match[] = await res.json();
          const fresh = list.find(m => m.id === before.id);
          if (fresh) {
            setUpcomingMatch(cur => (cur && cur.id === before.id
              ? { ...cur, rsvp_counts: fresh.rsvp_counts, mercenary_count: fresh.mercenary_count, regular_member_count: fresh.regular_member_count, my_rsvp: fresh.my_rsvp, rsvp_roster: fresh.rsvp_roster }
              : cur));
          }
        }
      } catch {
        // 인원수 새로고침만 실패한 것 — 이미 저장은 됐으니 화면의 임시 숫자를 그대로 둔다.
      }
    }
    setRsvpSaving(false);
  }

  async function switchTeam(teamId: string) {
    if (switching) return;
    setSwitching(true);
    // 이전 팀 데이터 즉시 초기화
    setUpcomingMatch(null);
    setRosterOpen(null);
    setH2h(null);
    setH2hOpen(false);
    setAssignments([]);
    setMatchStats(null);
    setRecentFeedbackMatch(null);
    setRecentFeedback(null);
    setFeedbackLoaded(false);
    setMercenaryIds(new Set());
    await fetch("/api/team/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ team_id: teamId }),
    });
    // 사이드바에 팀 전환 알림 (AppLayout이 프로필 재요청)
    window.dispatchEvent(new Event("teamSwitch"));
    await Promise.all([fetchTeam(), fetchMyTeams(), fetchMatchData(), fetchMembers(), fetchDuesStatus()]);
    setShowMembers(false);
    setShowInvite(false);
    setSwitching(false);
  }

  // 앱을 새로 켤 때 먼저 보여줄 팀 지정/해제 (teamId가 null이면 해제)
  async function setStartTeam(teamId: string | null) {
    if (startTeamSaving) return;
    setStartTeamSaving(true);
    setStartTeamError("");
    try {
      const res = await fetch("/api/team/default", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_id: teamId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setStartTeamError(d.error ?? "시작 팀을 저장하지 못했어요");
      } else {
        setMyTeams(prev => prev.map(t => ({ ...t, is_default: teamId !== null && t.id === teamId })));
      }
    } catch {
      setStartTeamError("시작 팀을 저장하지 못했어요");
    }
    setStartTeamSaving(false);
  }

  function copyInviteLink() {
    const link = `${window.location.origin}/join?code=${team?.invite_code}`;
    navigator.clipboard.writeText(link);
    reportInviteEvent("share");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function changeRole(targetUserId: string, newRole: TeamRole) {
    const res = await fetch("/api/team/members", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_user_id: targetUserId, new_role: newRole }),
    });
    if (res.ok) fetchTeam();
    else alert((await res.json()).error);
  }

  async function kickMember(targetUserId: string, name: string) {
    if (!confirm(`"${name}"님을 팀에서 강퇴할까요?`)) return;
    const res = await fetch("/api/team/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_user_id: targetUserId }),
    });
    if (res.ok) fetchTeam();
    else alert((await res.json()).error);
  }

  // 포지션 카테고리 색상
  function getSlotStyle(label: string, memberId: string | undefined, isGK: boolean) {
    if (isGK) return "bg-amber-400 border-amber-300 text-gray-900";

    const pos = label.toUpperCase();
    // 수비
    if (/^(CB|LB|RB|LWB|RWB|SW|DC|DL|DR|WB|FB)/.test(pos))
      return "bg-blue-500 border-blue-400 text-white";
    // 공격
    if (/^(ST|CF|SS|LW|RW|LF|RF|FW|ATT|WG|CW)/.test(pos))
      return "bg-red-500 border-red-400 text-white";
    // 미드필더 (기본)
    return "bg-emerald-400 border-emerald-300 text-gray-900";
  }

  function formatDate(dateStr: string) {
    // UTC 파싱 오류 방지: 로컬 시간으로 파싱
    const [year, month, day] = dateStr.split("-").map(Number);
    const d = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return {
      label: diff > 0 ? `D-${diff}` : diff === 0 ? "오늘" : `D+${Math.abs(diff)}`,
      isUpcoming: diff >= 0,
      formatted: `${month}월 ${day}일 (${["일","월","화","수","목","금","토"][d.getDay()]})`,
    };
  }

  function changeQuarter(idx: number) {
    updateTrackIdx(idx + 1);
    setActiveQuarter(idx);
  }

  function slideTo(newTrackIdx: number, n: number) {
    // 범위 클램핑: 빠른 스와이프로 범위 초과 방지
    newTrackIdx = Math.max(0, Math.min(n + 1, newTrackIdx));
    updateTrackIdx(newTrackIdx);
    if (newTrackIdx === 0) setActiveQuarter(n - 1);
    else if (newTrackIdx === n + 1) setActiveQuarter(0);
    else setActiveQuarter(newTrackIdx - 1);
  }

  function onCarouselTransitionEnd(n: number) {
    // ref로 최신값 참조 (state는 클로저 캡처 시점 문제)
    const current = trackIdxRef.current;
    if (current !== 0 && current !== n + 1) return;
    const newIdx = current === 0 ? n : 1;
    const newActive = newIdx - 1;

    // 모든 transition 끄고 → 위치+내용 동시 업데이트 → transition 복원
    setIsJumping(true);
    updateTrackIdx(newIdx);
    setActiveQuarter(newActive);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setIsJumping(false))
    );
  }

  // 터치
  function onTouchStart(e: React.TouchEvent) {
    dragStartX.current = e.touches[0].clientX;
    setIsDragging(true);
  }
  function onTouchMove(e: React.TouchEvent) {
    setDragOffset(e.touches[0].clientX - dragStartX.current);
  }
  function onTouchEnd(e: React.TouchEvent) {
    const dx = e.changedTouches[0].clientX - dragStartX.current;
    setIsDragging(false);
    setDragOffset(0);
    if (Math.abs(dx) > 50) {
      // ref로 최신 trackIdx 참조 (stale closure 방지)
      const current = trackIdxRef.current;
      slideTo(dx < 0 ? current + 1 : current - 1, assignments.length);
    }
  }

  // 마우스
  function onMouseDown(e: React.MouseEvent) {
    dragStartX.current = e.clientX;
    setIsDragging(true);
    function onMouseMove(ev: MouseEvent) { setDragOffset(ev.clientX - dragStartX.current); }
    function onMouseUp(ev: MouseEvent) {
      const dx = ev.clientX - dragStartX.current;
      setIsDragging(false);
      setDragOffset(0);
      if (Math.abs(dx) > 50) {
        // ref로 최신 trackIdx 참조 (클로저 캡처 시점 문제 방지)
        const current = trackIdxRef.current;
        slideTo(dx < 0 ? current + 1 : current - 1, assignments.length);
      }
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    }
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950">
        <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const joinedTeams = myTeams.filter(t => !t.is_mine);
  const ownedTeams = myTeams.filter(t => t.is_mine);
  const activeTeamColor = myTeams.find(t => t.is_active)?.color || "#10b981";

  // 새 팀(종목이 비어 있음)의 팀장이 처음 들어오면 다른 화면보다 먼저 종목을 고르게 한다. 기존 팀은 모두 종목이 정해져 있어 뜨지 않는다
  const needsSport = !!team && team.is_owner && team.sport === null;

  return (
    <AppLayout title="홈">
      {needsSport && <SportPicker current={null} onSelect={saveSport} />}
      {showImport && team?.is_owner && (
        <ImportMembersDialog closeIfNoSource onClose={() => setShowImport(false)} onDone={() => { void fetchMembers(); }} />
      )}
      {showNewTeam && (
        <SportPicker
          current={null}
          title="새 팀 만들기"
          description="종목마다 팀을 따로 만들어요. 팀 전환 탭으로 오갈 수 있어요."
          confirmLabel="팀 만들기"
          onSelect={createTeam}
          onCancel={() => { setShowNewTeam(false); setNewTeamName(""); }}
          extra={
            <input
              value={newTeamName}
              onChange={e => setNewTeamName(e.target.value)}
              maxLength={30}
              placeholder="팀 이름"
              aria-label="팀 이름"
              className="w-full bg-gray-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          }
        />
      )}
      {showSportChange && team?.is_owner && <SportPicker current={team.sport} onSelect={saveSport} onCancel={() => setShowSportChange(false)} />}
      <div className="px-4 py-6 max-w-2xl mx-auto space-y-5">

        {/* 신규 팀장 온보딩: 팀 이름 → 팀원 초대 → 첫 경기 → 포지션 배정 (모두 끝내거나 닫으면 사라짐) */}
        {team?.is_owner && matchStats && (
          <OnboardingChecklist
            teamId={team.id}
            teamName={team.name}
            inviteCode={team.invite_code}
            memberCount={team.members.length}
            matchCount={matchStats.matchCount}
            assignmentCount={matchStats.assignmentCount}
            onGoMatches={() => router.push("/matches")}
            onGoAssign={() => router.push("/assign")}
            onGoMyPage={() => router.push("/mypage")}
          />
        )}

        {/* 회비 미납 알림 배너 */}
        {myDuesStatus?.paid === false && myDuesStatus.amount > 0 && (
          <button
            onClick={() => router.push("/dues")}
            className="w-full bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-center gap-3 text-left"
          >
            <Wallet size={20} className="text-amber-400 shrink-0" strokeWidth={1.75} />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-amber-300 text-sm">이번 달 회비가 미납됐어요</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {myDuesStatus.amount.toLocaleString()}원 · 회비 페이지에서 확인해보세요
              </p>
            </div>
            <span className="text-amber-400 text-xs font-bold shrink-0">확인 →</span>
          </button>
        )}

        {/* 팀 전환 탭 — 종목별로 팀을 여러 개 운영할 수 있어서 소유한 팀·가입한 팀을 전부 보여준다 */}
        {myTeams.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[...ownedTeams, ...joinedTeams].map(t => (
              <button
                key={t.id}
                onClick={() => switchTeam(t.id)}
                disabled={switching}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all ${
                  t.is_active
                    ? t.is_mine ? "bg-emerald-500 text-black" : "bg-blue-500 text-white"
                    : "bg-white/5 text-gray-400 hover:bg-white/10"
                }`}
              >
                {t.is_mine ? <Home size={15} strokeWidth={2} /> : <Handshake size={15} strokeWidth={2} />}
                {t.is_mine ? (ownedTeams.length > 1 ? "" : "내 팀") : "가입한 팀"}
                <span className="text-xs opacity-75 font-normal truncate max-w-[100px]">{t.sport === "baseball" ? "⚾ " : ""}{t.name}</span>
                {t.is_default && <Star size={13} className="shrink-0 fill-current" aria-label="시작 팀" />}
              </button>
            ))}
            <button
              onClick={() => setShowNewTeam(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-white/5 text-gray-400 hover:bg-white/10 border border-dashed border-white/10 transition-colors whitespace-nowrap"
            >
              + 새 팀 만들기
            </button>
            {joinedTeams.length === 0 && (
              <button
                onClick={() => router.push("/join")}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-white/5 text-gray-400 hover:bg-white/10 border border-dashed border-white/10 transition-colors whitespace-nowrap"
              >
                + 팀 가입
              </button>
            )}
          </div>
        )}

        {/* 시작 팀 — 팀이 둘 이상일 때만. 지정하면 앱을 새로 켤 때마다 이 팀이 먼저 열린다 */}
        {myTeams.length > 1 && (() => {
          const active = myTeams.find(t => t.is_active);
          if (!active) return null;
          return (
            <div>
              <button
                type="button"
                onClick={() => setStartTeam(active.is_default ? null : active.id)}
                disabled={startTeamSaving}
                aria-pressed={!!active.is_default}
                className={`flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-bold border transition-colors disabled:opacity-60 ${
                  active.is_default
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                    : "bg-white/5 border-white/10 text-gray-400 hover:bg-white/10"
                }`}
              >
                <Star size={15} className={active.is_default ? "fill-current" : ""} />
                {active.is_default ? "시작 팀이에요 · 해제하기" : "이 팀을 앱 시작 팀으로"}
              </button>
              <p className="text-[11px] text-gray-600 mt-1.5 px-1">
                {active.is_default
                  ? "앱을 새로 켤 때마다 이 팀이 먼저 열려요."
                  : "정해 두면 다른 팀을 보다 나가도 앱을 새로 켤 때 이 팀으로 열려요."}
              </p>
              {startTeamError && <p className="text-xs text-red-400 mt-1 px-1">{startTeamError}</p>}
            </div>
          );
        })()}

        {/* 팀 카드 */}
        {team && (
          <div className="bg-gray-900 rounded-lg border border-white/5 p-5">
            <div className="flex items-center gap-4">
              {/* 팀 로고 */}
              <div
                className="w-14 h-14 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden"
                style={{ backgroundColor: `${activeTeamColor}1A`, borderColor: `${activeTeamColor}40` }}
              >
                {team.logo_url ? (
                  <img src={team.logo_url} alt={team.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="font-black text-xl" style={{ color: activeTeamColor }}>{team.name[0]}</span>
                )}
              </div>
              {/* 팀 정보 */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <p className="font-bold text-white text-base truncate">{team.name}</p>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${ROLE_COLOR[team.my_role]}`}>
                    {ROLE_LABEL[team.my_role]}
                  </span>
                </div>
                {/* 아바타 */}
                <div className="flex -space-x-2 mb-1">
                  {team.members.slice(0, 7).map((m, i) =>
                    m.users?.image ? (
                      <img key={i} src={m.users.image.replace(/^http:\/\//, 'https://')} alt={m.users.name} referrerPolicy="no-referrer" className="w-7 h-7 rounded-full ring-2 ring-gray-900" onError={e => { (e.target as HTMLImageElement).style.display='none'; }} />
                    ) : (
                      <div key={i} className="w-7 h-7 rounded-full ring-2 ring-gray-900 bg-emerald-500/20 flex items-center justify-center"><User size={12} className="text-emerald-400" /></div>
                    )
                  )}
                  {team.members.length > 7 && (
                    <div className="w-7 h-7 rounded-full ring-2 ring-gray-900 bg-white/10 flex items-center justify-center text-[10px] text-gray-400 font-bold">
                      +{team.members.length - 7}
                    </div>
                  )}
                </div>
                {/* 팀원 수 */}
                <p className="text-xs text-gray-500">
                  팀원 {team.members.length}명
                  {team.sport && <span> · {SPORT_OPTIONS.find(o => o.value === team.sport)?.label}</span>}
                  {team.is_owner && team.members.length <= 1 && (
                    <button onClick={() => setShowSportChange(true)} className="ml-1.5 text-emerald-400 hover:text-emerald-300 font-semibold">종목 변경</button>
                  )}
                </p>
              </div>
              {/* 버튼 */}
              <div className="flex flex-col gap-2 shrink-0">
                <button
                  onClick={() => { setShowMembers(true); setShowInvite(false); setMemberPage(0); }}
                  className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-colors bg-white/5 text-gray-400 hover:bg-white/10"
                >
                  <Users size={13} /> 팀원
                </button>
                {team.is_owner && (
                  <button
                    onClick={() => { setShowInvite(true); setShowMembers(false); }}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-colors bg-white/5 text-gray-400 hover:bg-white/10"
                  >
                    <Link2 size={13} /> 초대
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── 포지션 배정 슬라이더 ── */}
        {upcomingMatch && (() => {
          const { label, isUpcoming, formatted } = formatDate(upcomingMatch.match_date);

          if (!isUpcoming) {
            return (
              <div className="bg-gray-900 rounded-lg border border-white/5 p-5 text-center">
                <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">다가오는 경기</p>
                <Calendar size={30} strokeWidth={1.5} className="opacity-30 mx-auto mb-2" />
                <p className="text-sm text-gray-400 font-medium">다가오는 경기가 없어요</p>
                <p className="text-xs text-gray-600 mt-1 max-w-[240px] mx-auto leading-relaxed break-keep">경기를 등록하면 포지션 배정, 참석 체크, 경기 후 피드백까지 이어서 관리할 수 있어요</p>
                {team?.can_manage && (
                  <button
                    onClick={() => router.push("/matches")}
                    className="mt-3 text-xs text-emerald-400 hover:text-emerald-300 font-semibold border border-emerald-500/30 px-3 py-1.5 rounded-lg hover:bg-emerald-500/10 transition-colors"
                  >
                    경기 등록하러 가기 →
                  </button>
                )}
              </div>
            );
          }

          return (
            <div className="bg-gray-900 rounded-lg border border-white/5 overflow-hidden">
              {/* 경기 정보 헤더 */}
              <div className="flex items-center justify-between px-4 pt-4 pb-2">
                <div>
                  <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-0.5">다가오는 경기</p>
                  <p className="text-sm font-bold text-white">{upcomingMatch.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{formatted}{upcomingMatch.location ? ` · ${upcomingMatch.location}` : ""}</p>
                </div>
                <span className="text-sm font-black px-3 py-1.5 rounded-xl shrink-0 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {label}
                </span>
              </div>

              {/* RSVP 출석 현황 */}
              {isUpcoming && upcomingMatch.rsvp_counts && (() => {
                const rc = upcomingMatch.rsvp_counts;
                const maybeCount = Math.max(
                  rc.maybe,
                  (upcomingMatch.regular_member_count ?? 0) - rc.attending - rc.absent,
                );
                // 숫자를 누르면 그 칸의 이름 명단이 아래에 펼쳐진다
                const CHIPS: { key: RsvpStatus; label: string; icon: LucideIcon; count: number; color: string; open: string }[] = [
                  { key: "attending", label: "참석", icon: Check,      count: rc.attending, color: "text-emerald-400", open: "bg-emerald-500/10 border-emerald-500/30" },
                  { key: "absent",    label: "불참", icon: X,          count: rc.absent,    color: "text-red-400",     open: "bg-red-500/10 border-red-500/30" },
                  { key: "maybe",     label: "미정", icon: HelpCircle, count: maybeCount,   color: "text-gray-400",    open: "bg-white/10 border-white/20" },
                ];
                const openChip = CHIPS.find(c => c.key === rosterOpen) ?? null;
                const names = openChip ? upcomingMatch.rsvp_roster?.[openChip.key] ?? [] : [];
                return (
                  <div className="px-4 pb-3">
                    <div className="flex items-center gap-1.5">
                      {CHIPS.map(({ key, label, icon: Icon, count, color, open }) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setRosterOpen(cur => (cur === key ? null : key))}
                          aria-expanded={rosterOpen === key}
                          className={`flex items-center gap-1 text-xs font-semibold whitespace-nowrap px-2 py-1 rounded-lg border transition-colors ${color} ${
                            rosterOpen === key ? open : "border-transparent hover:bg-white/5"
                          }`}
                        >
                          <Icon size={13} /> {label} {count}
                        </button>
                      ))}
                      {(upcomingMatch.mercenary_count ?? 0) > 0 && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-amber-400 whitespace-nowrap px-2 py-1">
                          <Zap size={13} /> 용병 {upcomingMatch.mercenary_count}
                        </span>
                      )}
                    </div>
                    {openChip && (
                      <div className={`mt-2 rounded-xl border px-3 py-2.5 ${openChip.open}`}>
                        {names.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {names.map((n, i) => (
                              <span key={`${n}-${i}`} className="text-xs text-gray-200 bg-white/5 border border-white/10 px-2 py-0.5 rounded-full">{n}</span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-gray-500">
                            {openChip.key === "attending" ? "아직 참석하는 사람이 없어요" : openChip.key === "absent" ? "불참하는 사람이 없어요" : "미정인 사람이 없어요"}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 지난 맞대결 — 같은 상대와 지난번에 누가 골·어시를 넣었는지 (참석할 마음이 들도록) */}
              {isUpcoming && h2h && h2h.matchId === upcomingMatch.id && h2h.data && (() => {
                const d = h2h.data;
                const rec = [
                  d.record.win > 0 ? `${d.record.win}승` : "",
                  d.record.draw > 0 ? `${d.record.draw}무` : "",
                  d.record.loss > 0 ? `${d.record.loss}패` : "",
                ].filter(Boolean).join(" ");
                const mine = [
                  d.my_goals > 0 ? `${d.my_goals}골` : "",
                  d.my_assists > 0 ? `${d.my_assists}어시` : "",
                ].filter(Boolean).join(" ");
                const fmtDate = (s: string) => {
                  const [, mo, da] = s.split("-").map(Number);
                  return `${mo}월 ${da}일`;
                };
                return (
                  <div className="px-4 pb-3">
                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5">
                      <button
                        type="button"
                        onClick={() => setH2hOpen(o => !o)}
                        aria-expanded={h2hOpen}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-left"
                      >
                        <Swords size={15} className="text-amber-400 shrink-0" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-semibold text-gray-200 break-keep">
                            {d.opponent}와 지난 맞대결 {d.total_meetings}번{rec ? ` · ${rec}` : ""}
                          </span>
                          {mine && (
                            <span className="block text-[11px] font-semibold text-amber-400 mt-0.5 break-keep">
                              내가 이 상대한테 {mine} 넣었어요
                            </span>
                          )}
                        </span>
                        <ChevronDown size={15} className={`text-gray-500 shrink-0 transition-transform ${h2hOpen ? "rotate-180" : ""}`} />
                      </button>
                      {h2hOpen && (
                        <div className="px-3 pb-3 space-y-2.5 border-t border-amber-500/10 pt-2.5">
                          {d.meetings.map(m => {
                            const hasScore = m.score_us !== null && m.score_them !== null;
                            const res = !hasScore ? null : m.score_us! > m.score_them! ? "승" : m.score_us! < m.score_them! ? "패" : "무";
                            const resColor = res === "승" ? "text-emerald-400" : res === "패" ? "text-red-400" : "text-gray-400";
                            return (
                              <div key={m.match_id}>
                                <p className="text-[11px] text-gray-500 mb-1">
                                  {fmtDate(m.match_date)}
                                  {hasScore && (
                                    <span className={`ml-1.5 font-bold ${resColor}`}>{m.score_us}:{m.score_them} {res}</span>
                                  )}
                                </p>
                                {m.scorers.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {m.scorers.map((s, i) => (
                                      <span
                                        key={`${s.name}-${i}`}
                                        className={`text-xs px-2 py-0.5 rounded-full border ${
                                          s.is_me
                                            ? "text-amber-300 bg-amber-500/15 border-amber-500/30 font-semibold"
                                            : "text-gray-200 bg-white/5 border-white/10"
                                        }`}
                                      >
                                        {s.name} {[s.goals > 0 ? `${s.goals}골` : "", s.assists > 0 ? `${s.assists}어시` : ""].filter(Boolean).join(" ")}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-gray-600">골·어시 기록이 없어요</p>
                                )}
                              </div>
                            );
                          })}
                          {d.total_meetings > d.meetings.length && (
                            <p className="text-[10px] text-gray-600">최근 {d.meetings.length}경기만 보여요</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 내 참석 여부 — 홈에서 바로 선택 */}
              {isUpcoming && (() => {
                const [y, mo, d] = upcomingMatch.match_date.split("-").map(Number);
                const endsAt = upcomingMatch.match_end_time
                  ? new Date(y, mo - 1, d, ...(upcomingMatch.match_end_time.split(":").map(Number) as [number, number]))
                  : new Date(y, mo - 1, d, 23, 59, 59);
                if (new Date() >= endsAt) return null;

                const mine = upcomingMatch.my_rsvp ?? null;
                const BTNS: { key: RsvpStatus; label: string; icon: LucideIcon; active: string }[] = [
                  { key: "attending", label: "참석", icon: Check,      active: "bg-emerald-500 text-white border-emerald-500" },
                  { key: "absent",    label: "불참", icon: X,          active: "bg-red-500 text-white border-red-500" },
                  { key: "maybe",     label: "미정", icon: HelpCircle, active: "bg-gray-600 text-white border-gray-500" },
                ];
                return (
                  <div className="px-4 pb-3">
                    <p className="text-[10px] text-gray-600 mb-1.5">
                      {mine ? "내 참석 여부 (눌러서 바꿀 수 있어요)" : "참석 여부를 알려 주세요"}
                    </p>
                    <div className="flex gap-1.5">
                      {BTNS.map(({ key, label, icon: Icon, active }) => (
                        <button
                          key={key}
                          onClick={() => handleRsvp(key)}
                          disabled={rsvpSaving}
                          aria-pressed={mine === key}
                          className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors inline-flex items-center justify-center gap-1 disabled:opacity-60 ${
                            mine === key
                              ? active
                              : "bg-white/5 text-gray-500 border-white/10 hover:border-white/20 hover:text-gray-300"
                          }`}
                        >
                          <Icon size={13} strokeWidth={2} /> {label}
                        </button>
                      ))}
                    </div>
                    {rsvpError && <p className="text-[11px] text-red-400 mt-1.5">{rsvpError}</p>}
                  </div>
                );
              })()}

              {assignments.length > 0 ? (
                <>
                  {/* 쿼터 탭 */}
                  <div className="flex gap-1.5 px-4 py-2 overflow-x-auto">
                    {assignments.map((a, i) => (
                      <button
                        key={a.id}
                        onClick={() => changeQuarter(i)}
                        className={`shrink-0 text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                          activeQuarter === i
                            ? "bg-emerald-500 text-black"
                            : "bg-white/5 text-gray-400 hover:bg-white/10"
                        }`}
                      >
                        {a.session_name || `${i + 1}쿼터`}
                      </button>
                    ))}
                  </div>

                  {/* 캐러셀 */}
                  {(() => {
                    const n = assignments.length;
                    return (
                      <div
                        ref={carouselRef}
                        className="overflow-hidden pb-4 select-none cursor-grab active:cursor-grabbing"
                        onTouchStart={onTouchStart}
                        onTouchMove={onTouchMove}
                        onTouchEnd={onTouchEnd}
                        onMouseDown={onMouseDown}
                      >
                        {(() => {
                          const GAP = 12;
                          const cw = carouselWidth > 0 ? carouselWidth : 320;
                          const cardW = Math.floor(cw * 0.7);
                          const peek = (cw - cardW) / 2;
                          // cloned: [마지막클론, 0, 1, ..., n-1, 첫번째클론]
                          const cloned = [assignments[n - 1], ...assignments, assignments[0]];
                          const baseOffset = peek - trackIdx * (cardW + GAP);
                          return (
                            <div
                              ref={trackRef}
                              className="flex"
                              onTransitionEnd={() => onCarouselTransitionEnd(n)}
                              style={{
                                gap: `${GAP}px`,
                                transform: `translateX(${baseOffset + dragOffset}px)`,
                                transition: (isDragging || isJumping) ? "none" : "transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94)",
                              }}
                            >
                              {cloned.map((assignment, ci) => {
                                const isActive = ci === trackIdx;
                                const slots = assignment.formation_slots ?? [];
                                const result = assignment.result ?? {};
                                const realIdx = ((ci - 1) % n + n) % n;
                                return (
                                  <div
                                    key={`${ci}`}
                                    className="flex-shrink-0"
                                    style={{
                                      width: `${cardW}px`,
                                      opacity: isActive ? 1 : 0.4,
                                      transform: isActive ? "scale(1)" : "scale(0.93)",
                                      transition: isJumping ? "none" : "opacity 0.3s, transform 0.3s",
                                    }}
                                  >
                                    <div className="text-center mb-1.5">
                                      <span className={`text-[10px] font-bold ${isActive ? "text-emerald-400" : "text-gray-600"}`}>
                                        {assignment.session_name || `${realIdx + 1}쿼터`}
                                      </span>
                                    </div>
                                    {/* 축구장 */}
                                    <div className="relative w-full rounded-xl overflow-hidden"
                                      style={{
                                        paddingBottom: "110%",
                                        background: "linear-gradient(180deg, #166534 0%, #14532d 40%, #15803d 60%, #166534 100%)",
                                      }}
                                    >
                                      <div className="absolute inset-0 pointer-events-none">
                                        <div className="absolute border border-white/20 inset-[4%] rounded-sm" />
                                        <div className="absolute w-[92%] left-[4%] border-t border-white/20" style={{ top: "50%" }} />
                                        <div className="absolute border border-white/20 rounded-full"
                                          style={{ width: "22%", height: "17%", top: "41.5%", left: "39%" }} />
                                        <div className="absolute w-1.5 h-1.5 bg-white/30 rounded-full"
                                          style={{ top: "calc(50% - 3px)", left: "calc(50% - 3px)" }} />
                                        <div className="absolute border border-white/20"
                                          style={{ width: "46%", height: "14%", top: "4%", left: "27%" }} />
                                        <div className="absolute border border-white/20"
                                          style={{ width: "46%", height: "14%", bottom: "4%", left: "27%" }} />
                                        <div className="absolute border border-white/20"
                                          style={{ width: "24%", height: "6%", top: "4%", left: "38%" }} />
                                        <div className="absolute border border-white/20"
                                          style={{ width: "24%", height: "6%", bottom: "4%", left: "38%" }} />
                                      </div>
                                      {slots.map(slot => {
                                        const member = result[slot.id];
                                        const isGK = slot.id === "GK";
                                        const isMerc = member && mercenaryIds.has(member.id);
                                        const markerStyle = member
                                          ? getSlotStyle(slot.label, member.id, isGK)
                                          : "bg-white/15 border-white/25 text-white/50";
                                        return (
                                          <div key={slot.id}
                                            className="absolute transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                                            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                                          >
                                            <div className={`w-7 h-7 flex items-center justify-center rounded-full font-black text-[8px] shadow-lg border-2 ${markerStyle} ${isMerc ? "ring-2 ring-white ring-offset-1 ring-offset-transparent" : ""}`}>
                                              {slot.label}
                                            </div>
                                            {member && (
                                              <span className="mt-1.5 text-[8px] font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                                                {member.name}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })()}

                  {/* 인디케이터 */}
                  {assignments.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5 pb-4">
                      {assignments.map((_, i) => (
                        <button key={i} onClick={() => changeQuarter(i)}
                          className={`rounded-full transition-all ${activeQuarter === i ? "w-4 h-1.5 bg-emerald-400" : "w-1.5 h-1.5 bg-white/20 hover:bg-white/40"}`}
                        />
                      ))}
                    </div>
                  )}

                  {/* 이미 배정이 있어도 관리자는 여기서 바로 배정 화면으로 이동 */}
                  {team?.can_manage && (
                    <div className="px-4 pb-4">
                      <button
                        onClick={() => router.push(`/assign?matchId=${upcomingMatch.id}`)}
                        className="w-full text-xs text-emerald-400 hover:text-emerald-300 font-bold border border-emerald-500/30 py-2 rounded-xl hover:bg-emerald-500/10 transition-colors"
                      >
                        배정하기 →
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="px-4 pb-5 text-center">
                  <div className="py-6 flex flex-col items-center gap-2">
                    <Target size={30} strokeWidth={1.5} className="opacity-30" />
                    <p className="text-xs text-gray-500 font-medium">아직 포지션 배정이 없어요</p>
                    <p className="text-[11px] text-gray-600 max-w-[220px] leading-relaxed break-keep">배정을 저장하면 쿼터별 출전 명단을 팀원들에게 바로 공유할 수 있어요</p>
                    {team?.can_manage && (
                      <button
                        onClick={() => router.push(`/assign?matchId=${upcomingMatch.id}`)}
                        className="mt-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold border border-emerald-500/30 px-3 py-1.5 rounded-lg hover:bg-emerald-500/10 transition-colors"
                      >
                        배정하러 가기 →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* ── 팀 라운지: 열려 있으면 바로 입장, 없으면 없다고 안내 (라운지를 쓸 수 있는 팀만) ── */}
        {team?.lounge_enabled && <LoungeHomeCard key={team.id} />}

        {/* ── 최근 경기 피드백 ── */}
        {feedbackLoaded && (
          <div className="bg-gray-900 rounded-lg border border-white/5 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <FileText size={15} className="text-gray-400" />
                <p className="text-sm font-bold text-white">최근 경기 피드백</p>
              </div>
              {recentFeedbackMatch && recentFeedback && (
                <button
                  onClick={() => router.push(`/feedback?matchId=${recentFeedbackMatch.id}`)}
                  className="text-[10px] text-emerald-400 hover:text-emerald-300 font-semibold"
                >
                  자세히 →
                </button>
              )}
            </div>

            {!recentFeedback || (!recentFeedback.team_feedback?.trim() && !recentFeedback.player_feedbacks?.some(p => p.feedback?.trim())) ? (
              <div className="flex flex-col items-center gap-2 py-5">
                <MessageCircle size={30} strokeWidth={1.5} className="opacity-30" />
                <p className="text-xs text-gray-500 font-medium">아직 피드백이 없습니다</p>
                <p className="text-[11px] text-gray-600 leading-relaxed text-center break-keep">경기 후 피드백을 남기면 선수별 성장 기록으로 쌓여요</p>
                {recentFeedbackMatch && team?.can_manage && (
                  <button
                    onClick={() => router.push(`/feedback?matchId=${recentFeedbackMatch.id}`)}
                    className="mt-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold border border-emerald-500/30 px-3 py-1.5 rounded-lg hover:bg-emerald-500/10 transition-colors"
                  >
                    피드백 작성하기 →
                  </button>
                )}
              </div>
            ) : (
              <>
                {recentFeedback.team_feedback && (
                  <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl px-3 py-2.5 mb-3">
                    <p className="text-[10px] text-emerald-400 font-bold mb-1 uppercase tracking-wider">팀 피드백</p>
                    <p className="text-xs text-gray-300 leading-relaxed line-clamp-2">{recentFeedback.team_feedback}</p>
                  </div>
                )}
                {recentFeedback.player_feedbacks?.filter(p => p.feedback?.trim()).length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {recentFeedback.player_feedbacks.filter(p => p.feedback?.trim()).slice(0, 3).map((p, i) => (
                      <div key={i} className="flex items-start gap-2 bg-white/3 rounded-xl px-3 py-2 border border-white/5">
                        <span className="text-xs font-bold text-white shrink-0 min-w-[48px] truncate">{p.name}</span>
                        <span className="text-[10px] text-gray-400 leading-relaxed line-clamp-1">— {p.feedback}</span>
                      </div>
                    ))}
                    {recentFeedback.player_feedbacks.filter(p => p.feedback?.trim()).length > 3 && (
                      <p className="text-[10px] text-gray-600 text-center pt-1">
                        외 {recentFeedback.player_feedbacks.filter(p => p.feedback?.trim()).length - 3}명 더보기
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

      </div>

      {/* ─── 팀원 모달 ─── */}
      {showMembers && team && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          onClick={() => setShowMembers(false)}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative flex min-h-full items-center justify-center px-4 py-6">
          <div
            className="relative bg-gray-900 border border-white/10 rounded-lg w-full max-w-lg flex flex-col"
            style={{ maxHeight: "80vh" }}
            onClick={e => e.stopPropagation()}
          >
            {/* 헤더 - 고정 */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 shrink-0">
              <h3 className="font-bold text-white text-base">팀원 목록</h3>
              <button
                onClick={() => setShowMembers(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors text-xl leading-none"
              >
                ×
              </button>
            </div>
            {/* 목록 */}
            {(() => {
              const totalPages  = Math.ceil(team.members.length / PAGE_SIZE);
              const paged       = team.members.slice(memberPage * PAGE_SIZE, (memberPage + 1) * PAGE_SIZE);
              return (
                <>
                  <div className="overflow-y-auto flex-1 px-5 py-4 flex flex-col gap-2">
                    {paged.map((m, idx) => (
                      <div key={m.user_id} className="flex items-center gap-3 bg-white/3 rounded-lg px-4 py-3 border border-white/5">
                        {/* 번호 */}
                        <span className="text-xs text-gray-700 w-5 shrink-0 text-right">{memberPage * PAGE_SIZE + idx + 1}</span>
                        {m.users?.image ? (
                          <img src={m.users.image.replace(/^http:\/\//, 'https://')} alt="" referrerPolicy="no-referrer" className="w-9 h-9 rounded-full shrink-0" onError={e => { const t = e.target as HTMLImageElement; t.style.display='none'; t.parentElement!.innerHTML='<div class="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-sm shrink-0">👤</div>'; }} />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center shrink-0"><User size={16} className="text-gray-400" /></div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{m.users?.name ?? "이름 없음"}</p>
                        </div>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${ROLE_COLOR[m.role]}`}>
                          {ROLE_LABEL[m.role]}
                        </span>
                        {team.is_owner && m.role !== "owner" && (
                          <div className="flex gap-1 shrink-0">
                            <PickerSelect
                              className="text-xs !min-h-[32px] !px-2 !py-1"
                              title={`${m.users?.name ?? "팀원"} 역할 변경`}
                              placeholder="역할"
                              value={m.role}
                              onChange={v => changeRole(m.user_id, v as TeamRole)}
                              options={[
                                ...(["manager", "coach", "president", "treasurer"] as const).map(r => {
                                  // 이 사람이 이미 그 역할이면 선택 가능, 아니면 정원이 남아 있어야 한다
                                  const full = m.role !== r && isRoleFull(r, team.members.filter(x => x.role === r).length);
                                  return { value: r, label: ROLE_LABEL[r], disabled: full, note: full ? "정원 참" : undefined };
                                }),
                                { value: "member", label: "팀원" },
                              ]}
                            />
                            <button
                              onClick={() => kickMember(m.user_id, m.users?.name)}
                              className="text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2 py-1 rounded-lg transition-colors"
                            >
                              강퇴
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 페이지네이션 - 고정 */}
                  {totalPages > 1 && (
                    <div className="shrink-0 flex items-center justify-between px-5 py-3 border-t border-white/5">
                      <button
                        onClick={() => setMemberPage(p => Math.max(0, p - 1))}
                        disabled={memberPage === 0}
                        className="text-sm px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        ‹ 이전
                      </button>
                      <span className="text-xs text-gray-500">
                        {memberPage + 1} / {totalPages}
                        <span className="text-gray-700 ml-1">({team.members.length}명)</span>
                      </span>
                      <button
                        onClick={() => setMemberPage(p => Math.min(totalPages - 1, p + 1))}
                        disabled={memberPage === totalPages - 1}
                        className="text-sm px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        다음 ›
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
          </div>
        </div>
      )}

      {/* ─── 초대 모달 ─── */}
      {showInvite && team && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          onClick={() => setShowInvite(false)}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative flex min-h-full items-center justify-center px-4 py-6">
          <div
            className="relative bg-gray-900 border border-white/10 rounded-lg w-full max-w-lg p-5"
            onClick={e => e.stopPropagation()}
          >
            {/* 헤더 */}
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">팀원 초대</h3>
              <button
                onClick={() => setShowInvite(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors text-xl leading-none"
              >
                ×
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">초대 링크를 공유하면 팀에 합류할 수 있어요</p>
            <div className="flex gap-2 mb-4">
              <div className="flex-1 bg-white/5 rounded-xl px-3 py-2.5 text-xs text-gray-400 font-mono truncate border border-white/5">
                {`${typeof window !== "undefined" ? window.location.origin : ""}/join?code=${team.invite_code}`}
              </div>
              <button
                onClick={copyInviteLink}
                className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  copied ? "bg-emerald-500 text-black" : "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400"
                }`}
              >
                {copied ? <span className="inline-flex items-center gap-1"><Check size={13} /> 복사됨</span> : "복사"}
              </button>
            </div>
            <div className="bg-white/3 border border-white/5 rounded-xl px-4 py-3 flex items-center justify-between">
              <span className="text-xs text-gray-500">초대 코드</span>
              <span className="font-mono font-bold text-gray-300 text-sm tracking-widest">{team.invite_code}</span>
            </div>
          </div>
          </div>
        </div>
      )}

    </AppLayout>
  );
}
