import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, isOwner } from "@/lib/team";
import { parseClientInviteEvent } from "@/lib/inviteEvents";
import { recordInviteEvent } from "@/lib/inviteEventLog";

// 초대 퍼널 기록 (브라우저용): share = 팀장이 초대 링크를 내보냄, open = 초대받은 사람이 합류 화면을 엶.
// join / blocked 는 /api/team/join 이 결과를 보고 직접 기록하므로 여기서는 받지 않는다.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const kind = parseClientInviteEvent(body?.kind);
  if (!kind) return NextResponse.json({ error: "알 수 없는 종류예요" }, { status: 400 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (kind === "share") {
    // 내가 보고 있는 팀의 팀장만 기록 (남의 팀 숫자를 부풀릴 수 없게)
    if (!teamId) return NextResponse.json({ ok: true });
    const role = await getUserRole(userId, teamId);
    if (!isOwner(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    await recordInviteEvent(teamId, userId, "share");
    return NextResponse.json({ ok: true });
  }

  // open: 초대 코드로 팀을 찾는다. 코드가 틀려도 같은 응답을 줘서 코드 유효성을 알려주지 않는다.
  const code = typeof body?.invite_code === "string" ? body.invite_code.trim().toLowerCase() : "";
  if (!code || code.length > 64) return NextResponse.json({ ok: true });

  const { data: teams } = await supabaseAdmin
    .from("teams")
    .select("id, owner_id")
    .eq("invite_code", code)
    .limit(1);
  const team = teams?.[0];
  if (!team) return NextResponse.json({ ok: true });

  // 팀장 본인이나 이미 팀원인 사람이 링크를 열어 본 건 "초대받은 사람"이 아니라서 세지 않는다
  if (team.owner_id === userId) return NextResponse.json({ ok: true });
  const { data: already } = await supabaseAdmin
    .from("team_users")
    .select("id")
    .eq("team_id", team.id)
    .eq("user_id", userId)
    .limit(1);
  if (already?.length) return NextResponse.json({ ok: true });

  await recordInviteEvent(team.id, userId, "open");
  return NextResponse.json({ ok: true });
}
