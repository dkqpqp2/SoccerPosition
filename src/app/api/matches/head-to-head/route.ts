import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam } from "@/lib/team";
import { buildHeadToHead, opponentOf, sameOpponentKey } from "@/lib/headToHead";

/** GET /api/matches/head-to-head?matchId=xxx
 *  → 이 경기 상대와 지난번에 어떻게 싸웠고 누가 골·어시를 넣었는지. 처음 만나는 상대면 { head_to_head: null }
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!teamId) return NextResponse.json({ head_to_head: null });

  const matchId = req.nextUrl.searchParams.get("matchId");
  if (!matchId) return NextResponse.json({ error: "matchId required" }, { status: 400 });

  // 부모(경기)가 이 팀 소속인지 확인
  const { data: upcomingRows } = await supabaseAdmin
    .from("matches")
    .select("id, title, match_date")
    .eq("id", matchId)
    .eq("team_id", teamId)
    .limit(1);
  const upcoming = upcomingRows?.[0];
  if (!upcoming) return NextResponse.json({ error: "경기를 찾을 수 없어요" }, { status: 404 });

  const opponent = opponentOf(upcoming.title);
  if (!opponent) return NextResponse.json({ head_to_head: null });
  const key = sameOpponentKey(opponent);

  const { data: pastRaw, error } = await supabaseAdmin
    .from("matches")
    .select("id, title, match_date, score_us, score_them")
    .eq("team_id", teamId)
    .lt("match_date", upcoming.match_date);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 같은 상대와의 지난 경기만 추려서 기록을 조회한다
  const past = (pastRaw ?? []).filter(m => {
    const o = opponentOf(m.title);
    return o !== null && sameOpponentKey(o) === key;
  });
  if (past.length === 0) return NextResponse.json({ head_to_head: null });

  // 골·어시를 넣은 사람은 이미 나간 팀원이나 용병일 수 있어 left_at/용병 필터는 걸지 않는다 (이 팀 소속 id만 이름으로 변환)
  const [{ data: stats }, { data: members }, { data: mine }] = await Promise.all([
    supabaseAdmin.from("match_stats").select("match_id, member_id, goals, assists").eq("team_id", teamId).in("match_id", past.map(m => m.id)),
    supabaseAdmin.from("team_members").select("id, name").eq("team_id", teamId),
    userId
      ? supabaseAdmin.from("team_members").select("id").eq("team_id", teamId).eq("user_id", userId).limit(1)
      : Promise.resolve({ data: null }),
  ]);

  const head = buildHeadToHead({
    upcoming,
    matches: past,
    stats: stats ?? [],
    names: new Map((members ?? []).map(m => [m.id, m.name])),
    myMemberId: mine?.[0]?.id ?? null,
  });

  return NextResponse.json({ head_to_head: head });
}
