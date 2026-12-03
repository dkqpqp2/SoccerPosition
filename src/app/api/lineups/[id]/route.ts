import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage } from "@/lib/team";
import { validateLineup } from "@/lib/lineup";
import { getActiveTeamMemberIds, LINEUP_COLUMNS, DUPLICATE_NAME_ERROR } from "@/lib/lineupDb";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data } = await supabaseAdmin.from("baseball_lineups").select(LINEUP_COLUMNS).eq("id", id).eq("team_id", teamId).limit(1);
  if (!data || data.length === 0) return NextResponse.json({ error: "라인업을 찾을 수 없어요." }, { status: 404 });
  return NextResponse.json(data[0]);
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) return NextResponse.json({ error: "라인업 권한이 없어요. 감독·코치·회장·팀장만 가능해요." }, { status: 403 });

  const { data: cur } = await supabaseAdmin.from("baseball_lineups").select("id, match_id").eq("id", id).eq("team_id", teamId).limit(1);
  if (!cur || cur.length === 0) return NextResponse.json({ error: "라인업을 찾을 수 없어요." }, { status: 404 });
  const matchId = (cur[0].match_id as string | null) ?? null; // 경기 연결은 바꾸지 않는다

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "요청이 올바르지 않아요." }, { status: 400 }); }

  const checked = validateLineup(body, await getActiveTeamMemberIds(teamId));
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
  const v = checked.value;

  // 이름 중복(자기 자신 제외)
  const dupQuery = supabaseAdmin.from("baseball_lineups").select("id").eq("team_id", teamId).eq("name", v.name).neq("id", id);
  const { data: dup } = await (matchId ? dupQuery.eq("match_id", matchId) : dupQuery.is("match_id", null)).limit(1);
  if (dup && dup.length > 0) return NextResponse.json({ error: DUPLICATE_NAME_ERROR(v.name) }, { status: 409 });

  const { data, error } = await supabaseAdmin
    .from("baseball_lineups")
    .update({
      name: v.name,
      use_dh: v.use_dh,
      batting_order: v.batting_order,
      pitcher_member_id: v.pitcher_member_id,
      bench: v.bench,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("team_id", teamId)
    .select(LINEUP_COLUMNS)
    .limit(1);
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: DUPLICATE_NAME_ERROR(v.name) }, { status: 409 });
    return NextResponse.json({ error: "라인업을 저장하지 못했어요." }, { status: 500 });
  }
  if (!data || data.length === 0) return NextResponse.json({ error: "라인업을 찾을 수 없어요." }, { status: 404 });
  return NextResponse.json(data[0]);
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) return NextResponse.json({ error: "라인업 권한이 없어요. 감독·코치·회장·팀장만 가능해요." }, { status: 403 });

  const { error } = await supabaseAdmin.from("baseball_lineups").delete().eq("id", id).eq("team_id", teamId);
  if (error) return NextResponse.json({ error: "라인업을 지우지 못했어요." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
