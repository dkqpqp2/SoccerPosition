// 통계 "그래프" 탭에 쓰는 계산: 월별 집계, 선수 레이더 값, 공격 포인트 순위.

export interface MonthlyMatch { id: string; match_date: string } // YYYY-MM-DD
export interface MonthlyStat { match_id: string; member_id: string; goals: number; assists: number }
export interface MonthlyAttendee { match_id: string; member_id: string }

export interface PlayerMonthly { goals: number[]; assists: number[]; games: number[] }
export interface MonthlyBreakdown {
  team: { goals: number[]; assists: number[]; matches: number[] };
  players: Record<string, PlayerMonthly>;
}

const zeros = () => new Array<number>(12).fill(0);

// 날짜 문자열에서 월만 꺼낸다 (new Date("2026-12-31")은 UTC로 읽혀 날짜가 밀릴 수 있다)
function monthIndex(date: string): number {
  const m = Number(date.split("-")[1]);
  return m >= 1 && m <= 12 ? m - 1 : -1;
}

/** 이미 이 팀·해당 연도로 걸러진 경기/기록을 월별(0=1월)로 집계한다. 목록에 없는 경기의 기록은 무시. */
export function buildMonthly(args: {
  matches: MonthlyMatch[];
  stats: MonthlyStat[];
  attendees: MonthlyAttendee[];
}): MonthlyBreakdown {
  const monthByMatch = new Map<string, number>();
  const team = { goals: zeros(), assists: zeros(), matches: zeros() };
  args.matches.forEach(m => {
    const i = monthIndex(m.match_date);
    if (i < 0) return;
    monthByMatch.set(m.id, i);
    team.matches[i]++;
  });

  const players: Record<string, PlayerMonthly> = {};
  const of = (id: string) => (players[id] ??= { goals: zeros(), assists: zeros(), games: zeros() });

  args.stats.forEach(s => {
    const i = monthByMatch.get(s.match_id);
    if (i === undefined) return;
    team.goals[i] += s.goals;
    team.assists[i] += s.assists;
    const p = of(s.member_id);
    p.goals[i] += s.goals;
    p.assists[i] += s.assists;
  });

  const seen = new Set<string>();
  args.attendees.forEach(a => {
    const i = monthByMatch.get(a.match_id);
    if (i === undefined) return;
    const key = `${a.match_id}:${a.member_id}`;
    if (seen.has(key)) return; // 같은 경기 중복 행은 한 번만
    seen.add(key);
    of(a.member_id).games[i]++;
  });

  return { team, players };
}

export const RADAR_LABELS = ["골", "도움", "참석", "키퍼", "꾸준함"] as const;

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const ratio = (v: number, max: number) => (max > 0 ? clamp01(v / max) : 0);

/** 레이더 5축(골·도움·참석·키퍼·꾸준함) 값 0~1. 골·도움·키퍼는 팀 안 최대 대비, 참석은 참석률, 꾸준함은 경기가 있던 달 중 출전한 달의 비율. */
export function radarValues(
  p: { goals: number; assists: number; attendance_rate: number; gk_quarters: number; monthlyGames: number[] },
  team: { maxGoals: number; maxAssists: number; maxGk: number; matchMonths: boolean[] },
): number[] {
  const active = team.matchMonths.filter(Boolean).length;
  const played = team.matchMonths.filter((has, i) => has && (p.monthlyGames[i] ?? 0) > 0).length;
  return [
    ratio(p.goals, team.maxGoals),
    ratio(p.assists, team.maxAssists),
    clamp01(p.attendance_rate / 100),
    ratio(p.gk_quarters, team.maxGk),
    active > 0 ? clamp01(played / active) : 0,
  ];
}

/** 공격 포인트(골+어시) 많은 순, 같으면 골, 그래도 같으면 이름 순. 골·어시 모두 0인 사람은 뺀다. */
export function rankByPoints<T extends { name: string; goals: number; assists: number }>(players: T[]): T[] {
  return players
    .filter(p => p.goals + p.assists > 0)
    .sort((a, b) => (b.goals + b.assists) - (a.goals + a.assists) || b.goals - a.goals || a.name.localeCompare(b.name, "ko"));
}
