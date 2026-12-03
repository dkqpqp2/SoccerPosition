import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, isOwner } from "@/lib/team";
import { isLimitedRole, isRoleFull, roleFullMessage } from "@/lib/roleLimits";

/** 역할 변경 */
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!isOwner(role)) {
    return NextResponse.json({ error: "역할 변경은 팀장만 가능해요." }, { status: 403 });
  }

  const { target_user_id, new_role } = await req.json() as { target_user_id: string; new_role: string };
  if (!["manager", "coach", "president", "member", "treasurer"].includes(new_role)) {
    return NextResponse.json({ error: "유효하지 않은 역할이에요." }, { status: 400 });
  }
  if (target_user_id === userId) {
    return NextResponse.json({ error: "자기 자신의 역할은 변경할 수 없어요." }, { status: 400 });
  }

  // 대상이 이 팀 소속인지 확인 (다른 팀 id를 섞어 보내도 이 팀 기준으로만 센다)
  const { data: targetRows } = await supabaseAdmin
    .from("team_users")
    .select("role")
    .eq("team_id", teamId)
    .eq("user_id", target_user_id)
    .limit(1);
  const target = targetRows?.[0];
  if (!target) return NextResponse.json({ error: "팀원을 찾을 수 없어요." }, { status: 404 });

  // 역할별 최대 인원: 이미 그 역할인 사람은 그대로 통과, 아니면 정원이 남아 있어야 한다
  if (isLimitedRole(new_role) && target.role !== new_role) {
    const { count, error: countError } = await supabaseAdmin
      .from("team_users")
      .select("user_id", { count: "exact", head: true })
      .eq("team_id", teamId)
      .eq("role", new_role)
      .neq("user_id", target_user_id);
    if (countError) return NextResponse.json({ error: "현재 인원을 확인하지 못했어요." }, { status: 500 });
    if (isRoleFull(new_role, count ?? 0)) {
      return NextResponse.json({ error: roleFullMessage(new_role) }, { status: 409 });
    }
  }

  const { error } = await supabaseAdmin
    .from("team_users")
    .update({ role: new_role })
    .eq("team_id", teamId)
    .eq("user_id", target_user_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

/** 팀원 강퇴 */
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!isOwner(role)) {
    return NextResponse.json({ error: "강퇴는 팀장만 가능해요." }, { status: 403 });
  }

  const { target_user_id } = await req.json();
  if (target_user_id === userId) {
    return NextResponse.json({ error: "자기 자신은 강퇴할 수 없어요." }, { status: 400 });
  }

  // team_users에서 삭제 (앱 접근 차단)
  const { error } = await supabaseAdmin
    .from("team_users")
    .delete()
    .eq("team_id", teamId)
    .eq("user_id", target_user_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // team_members에 left_at 기록 (납부 기록 보존 + 회원 목록 제거)
  await supabaseAdmin
    .from("team_members")
    .update({ left_at: new Date().toISOString() })
    .eq("team_id", teamId)
    .eq("user_id", target_user_id)
    .is("left_at", null);

  return NextResponse.json({ success: true });
}
