import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam } from "@/lib/team";
import { buildMonthly } from "@/lib/statsGraph";

/** GET /api/stats/monthly?year=2026
 *  → 그래프 탭용 월별 집계 (팀 전체 + 선수별 골·어시·출전). 경기관리에 기록된 경기 기준이며,
 *    통계 화면에서 직접 입력한 추가 기록(player_stats)은 월을 알 수 없어 포함하지 않는다.
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { teamId } = await getUserAndTeam(session.user.id);
  if (!teamId) return NextResponse.json(buildMonthly({ matches: [], stats: [], attendees: [] }));

  const parsed = parseInt(req.nextUrl.searchParams.get("year") ?? "", 10);
  const year = Number.isFinite(parsed) && parsed >= 2000 && parsed <= 2100 ? parsed : new Date().getFullYear();

  const { data: matches, error } = await supabaseAdmin
    .from("matches")
    .select("id, match_date")
    .eq("team_id", teamId)
    .gte("match_date", `${year}-01-01`)
    .lte("match_date", `${year}-12-31`);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ids = (matches ?? []).map(m => m.id);
  if (ids.length === 0) return NextResponse.json(buildMonthly({ matches: [], stats: [], attendees: [] }));

  const [{ data: stats }, { data: attendees }] = await Promise.all([
    supabaseAdmin.from("match_stats").select("match_id, member_id, goals, assists").eq("team_id", teamId).in("match_id", ids),
    supabaseAdmin.from("match_attendees").select("match_id, member_id").eq("team_id", teamId).in("match_id", ids),
  ]);

  return NextResponse.json(buildMonthly({ matches: matches ?? [], stats: stats ?? [], attendees: attendees ?? [] }));
}
