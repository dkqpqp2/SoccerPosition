// 홈 "다가오는 경기" 카드의 '지난 맞대결': 같은 상대와 지난번에 어떻게 싸웠고 누가 골·어시를 넣었는지.
// 상대팀은 따로 저장하지 않고 경기 제목("우리팀 vs 상대")에서 꺼내므로, 표기가 조금 달라도 같은 팀으로 묶는다.

export interface H2hMatch {
  id: string;
  title: string | null;
  match_date: string; // YYYY-MM-DD
  score_us?: number | null;
  score_them?: number | null;
}

export interface H2hStat {
  match_id: string;
  member_id: string;
  goals: number;
  assists: number;
}

export interface H2hScorer {
  name: string;
  goals: number;
  assists: number;
  is_me: boolean;
}

export interface H2hMeeting {
  match_id: string;
  match_date: string;
  score_us: number | null;
  score_them: number | null;
  scorers: H2hScorer[];
}

export interface HeadToHead {
  opponent: string;
  total_meetings: number;
  record: { win: number; draw: number; loss: number };
  my_goals: number;
  my_assists: number;
  meetings: H2hMeeting[]; // 최근 순, 최대 MAX_MEETINGS경기
}

const MAX_MEETINGS = 3;

/** "우리팀 vs 상대" 제목에서 상대 이름. 형식이 아니면 null. */
export function opponentOf(title: string | null | undefined): string | null {
  if (!title) return null;
  const i = title.indexOf(" vs ");
  if (i < 0) return null;
  const opp = title.slice(i + 4).trim();
  return opp || null;
}

/** 같은 팀인지 비교하는 키: 공백·대소문자·앞뒤 "FC"를 무시 (HONG FC = HONGFC, 비상FC = 비상). */
export function sameOpponentKey(name: string): string {
  const base = name.replace(/\s+/g, "").toLowerCase();
  const stripped = base.replace(/^fc/, "").replace(/fc$/, "");
  return stripped || base;
}

export function buildHeadToHead(args: {
  upcoming: { id: string; title: string | null; match_date: string };
  matches: H2hMatch[];
  stats: H2hStat[];
  names: Map<string, string>; // team_members.id → 이름 (이 팀 소속만 넣을 것)
  myMemberId: string | null;
}): HeadToHead | null {
  const { upcoming, matches, stats, names, myMemberId } = args;
  const opponent = opponentOf(upcoming.title);
  if (!opponent) return null;
  const key = sameOpponentKey(opponent);

  const past = matches
    .filter(m => m.id !== upcoming.id && m.match_date < upcoming.match_date)
    .filter(m => {
      const o = opponentOf(m.title);
      return o !== null && sameOpponentKey(o) === key;
    })
    .sort((a, b) => b.match_date.localeCompare(a.match_date));
  if (past.length === 0) return null;

  const record = { win: 0, draw: 0, loss: 0 };
  let myGoals = 0;
  let myAssists = 0;
  const meetings: H2hMeeting[] = past.map(m => {
    const us = m.score_us ?? null;
    const them = m.score_them ?? null;
    if (us !== null && them !== null) {
      if (us > them) record.win++;
      else if (us < them) record.loss++;
      else record.draw++;
    }
    const scorers: H2hScorer[] = stats
      .filter(s => s.match_id === m.id && (s.goals > 0 || s.assists > 0) && names.has(s.member_id))
      .map(s => ({ name: names.get(s.member_id)!, goals: s.goals, assists: s.assists, is_me: s.member_id === myMemberId }))
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name, "ko"));
    scorers.forEach(s => {
      if (s.is_me) { myGoals += s.goals; myAssists += s.assists; }
    });
    return { match_id: m.id, match_date: m.match_date, score_us: us, score_them: them, scorers };
  });

  return {
    opponent,
    total_meetings: past.length,
    record,
    my_goals: myGoals,
    my_assists: myAssists,
    meetings: meetings.slice(0, MAX_MEETINGS),
  };
}

export interface OpponentSummary {
  name: string;       // 가장 최근에 쓴 표기
  games: number;
  win: number;
  draw: number;
  loss: number;
  gf: number;         // 득점 합계 (스코어가 입력된 경기만)
  ga: number;         // 실점 합계
  last_date: string;
  meetings: { date: string; us: number; them: number }[]; // 스코어가 입력된 경기, 오래된 순
}

/** 한 해 동안 어느 상대와 몇 번 했는지. 표기가 달라도 같은 팀으로 묶고, 경기 많은 순 → 최근에 만난 순 → 이름 순. */
export function summarizeOpponents(
  results: { match_date: string; title: string | null; score_us?: number | null; score_them?: number | null }[],
  year: string,
): OpponentSummary[] {
  const byKey = new Map<string, OpponentSummary>();
  results
    .filter(r => r.match_date.slice(0, 4) === year)
    .sort((a, b) => a.match_date.localeCompare(b.match_date)) // 오래된 것부터 넣어 이름은 마지막(최근) 표기가 남게
    .forEach(r => {
      const opp = opponentOf(r.title);
      if (!opp) return;
      const key = sameOpponentKey(opp);
      const cur = byKey.get(key) ?? { name: opp, games: 0, win: 0, draw: 0, loss: 0, gf: 0, ga: 0, last_date: r.match_date, meetings: [] };
      cur.name = opp;
      cur.games++;
      cur.last_date = r.match_date;
      const us = r.score_us ?? null;
      const them = r.score_them ?? null;
      if (us !== null && them !== null) {
        if (us > them) cur.win++;
        else if (us < them) cur.loss++;
        else cur.draw++;
        cur.gf += us;
        cur.ga += them;
        cur.meetings.push({ date: r.match_date, us, them });
      }
      byKey.set(key, cur);
    });
  return [...byKey.values()].sort(
    (a, b) => b.games - a.games || b.last_date.localeCompare(a.last_date) || a.name.localeCompare(b.name, "ko"),
  );
}
