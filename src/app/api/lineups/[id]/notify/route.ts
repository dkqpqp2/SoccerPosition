import { NextResponse, after } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage } from "@/lib/team";
import { sendPushToUsers } from "@/lib/push";

// POST - 이 라인업에 든 팀원들에게만 알림 발송 (관리자급이 버튼을 눌렀을 때만)
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "No team" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) return NextResponse.json({ error: "라인업 권한이 없어요. 감독·코치·회장·팀장만 가능해요." }, { status: 403 });

  const { id } = await params;
  const { data: rows } = await supabaseAdmin
    .from("baseball_lineups")
    .select("id, name, batting_order, pitcher_member_id, bench, match_id")
    .eq("id", id)
    .eq("team_id", teamId)
    .limit(1);
  const lineup = rows?.[0];
  if (!lineup) return NextResponse.json({ error: "라인업을 찾을 수 없어요" }, { status: 404 });

  // 타순·투수·후보에 든 선수 전체 (후보도 알아야 준비할 수 있다)
  const memberIds = [...new Set([
    ...((lineup.batting_order ?? []) as { member_id: string }[]).map(e => e.member_id),
    ...(lineup.pitcher_member_id ? [lineup.pitcher_member_id as string] : []),
    ...((lineup.bench ?? []) as string[]),
  ])];
  if (memberIds.length === 0) return NextResponse.json({ notified: 0 });

  let label = lineup.name as string;
  if (lineup.match_id) {
    const { data: m } = await supabaseAdmin.from("matches").select("match_date").eq("id", lineup.match_id).eq("team_id", teamId).limit(1);
    const date = m?.[0]?.match_date as string | undefined;
    if (date) {
      const [, mon, day] = date.split("-").map(Number);
      label = `${mon}월 ${day}일 경기`;
    }
  }

  // 같은 팀의 현재 팀원만, 계정이 연결된 사람만
  const { data: members } = await supabaseAdmin
    .from("team_members")
    .select("id, user_id")
    .eq("team_id", teamId)
    .is("left_at", null)
    .in("id", memberIds)
    .not("user_id", "is", null);

  const userIds = [...new Set((members ?? []).map(m => m.user_id as string))];
  if (userIds.length === 0) return NextResponse.json({ notified: 0 });

  const link = `/share/lineup/${lineup.id}`;
  await supabaseAdmin.from("notifications").insert(userIds.map(uid => ({
    user_id: uid,
    team_id: teamId,
    type: "lineup_published",
    title: "라인업 알림 ⚾",
    body: `${label} [${lineup.name}] 라인업이 나왔어요. 확인해보세요!`,
    link,
    is_read: false,
  })));

  after(() => sendPushToUsers(userIds.filter(uid => uid !== userId), {
    title: "라인업 알림 ⚾",
    body: `[${lineup.name}] 라인업을 확인해보세요!`,
    url: link,
  }));

  return NextResponse.json({ notified: userIds.length });
}
