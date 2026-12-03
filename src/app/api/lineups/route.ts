import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage } from "@/lib/team";
import { validateLineup } from "@/lib/lineup";
import { getActiveTeamMemberIds, LINEUP_COLUMNS, DUPLICATE_NAME_ERROR } from "@/lib/lineupDb";

// 읽기: 팀원 누구나 / 쓰기: canManage
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json([]);

  const matchId = new URL(req.url).searchParams.get("matchId");

  let query = supabaseAdmin
    .from("baseball_lineups")
    .select(LINEUP_COLUMNS)
    .eq("team_id", teamId)
    .order("created_at", { ascending: false });
  if (matchId) query = query.eq("match_id", matchId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "라인업을 불러오지 못했어요." }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) return NextResponse.json({ error: "라인업 권한이 없어요. 감독·코치·회장·팀장만 가능해요." }, { status: 403 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "요청이 올바르지 않아요." }, { status: 400 }); }

  const checked = validateLineup(body, await getActiveTeamMemberIds(teamId));
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
  const v = checked.value;

  // 경기에 연결하는 경우: 그 경기가 이 팀 경기인지 따로 확인(다른 팀 id 방지)
  const rawMatchId = (body as { match_id?: unknown }).match_id;
  let matchId: string | null = null;
  if (rawMatchId !== undefined && rawMatchId !== null && rawMatchId !== "") {
    if (typeof rawMatchId !== "string") return NextResponse.json({ error: "경기 정보가 올바르지 않아요." }, { status: 400 });
    const { data: m } = await supabaseAdmin.from("matches").select("id").eq("id", rawMatchId).eq("team_id", teamId).limit(1);
    if (!m || m.length === 0) return NextResponse.json({ error: "경기를 찾을 수 없어요." }, { status: 404 });
    matchId = rawMatchId;
  }

  // 같은 경기(또는 독립 세션) 안에서 이름 중복 방지
  const dupQuery = supabaseAdmin.from("baseball_lineups").select("id").eq("team_id", teamId).eq("name", v.name);
  const { data: dup } = await (matchId ? dupQuery.eq("match_id", matchId) : dupQuery.is("match_id", null)).limit(1);
  if (dup && dup.length > 0) return NextResponse.json({ error: DUPLICATE_NAME_ERROR(v.name) }, { status: 409 });

  const { data, error } = await supabaseAdmin
    .from("baseball_lineups")
    .insert({
      team_id: teamId,
      match_id: matchId,
      name: v.name,
      use_dh: v.use_dh,
      batting_order: v.batting_order,
      pitcher_member_id: v.pitcher_member_id,
      bench: v.bench,
      created_by: userId,
    })
    .select(LINEUP_COLUMNS)
    .limit(1);
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: DUPLICATE_NAME_ERROR(v.name) }, { status: 409 });
    return NextResponse.json({ error: "라인업을 저장하지 못했어요." }, { status: 500 });
  }
  return NextResponse.json(data?.[0] ?? null, { status: 201 });
}
