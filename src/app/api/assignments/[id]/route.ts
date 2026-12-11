import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage, sanitizeResult, sanitizeBackups, sanitizeAttendingMembersForTeam } from "@/lib/team";

const PERMISSION_ERROR = "포지션 배정 권한이 없어요. 팀장 또는 부팀장만 가능해요.";

// GET - 단일 배정 세션 조회 (전술판 "배정 불러오기" 등에서 사용)
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { teamId } = await getUserAndTeam(session.user.id);
  if (!teamId) return NextResponse.json({ error: "No team" }, { status: 404 });

  const { id } = await params;
  const { data, error } = await supabaseAdmin
    .from("position_assignments")
    .select("*")
    .eq("id", id)
    .eq("team_id", teamId)
    .single();

  if (error || !data) return NextResponse.json({ error: "배정을 찾을 수 없어요" }, { status: 404 });
  return NextResponse.json(data);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "No team" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) {
    return NextResponse.json({ error: PERMISSION_ERROR }, { status: 403 });
  }

  const { id } = await params;
  const { result, backups, formation_name, formation_id, formation_slots, attending_members } = await req.json();

  // result에 담긴 member id가 실제 이 팀 소속인지 검증 — 아니면 미배정(null) 처리
  const safeResult = await sanitizeResult(result, teamId);

  const updatePayload: Record<string, unknown> = { result: safeResult, formation_name, formation_id, formation_slots };
  // 후보는 보낸 경우에만 바꾼다(후보를 모르는 옛 화면이 저장해도 기존 후보를 지우지 않게)
  if (backups !== undefined) updatePayload.backups = await sanitizeBackups(backups, teamId);
  if (attending_members !== undefined) updatePayload.attending_members = await sanitizeAttendingMembersForTeam(attending_members, teamId);

  const { data, error } = await supabaseAdmin
    .from("position_assignments")
    .update(updatePayload)
    .eq("id", id)
    .eq("team_id", teamId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

/** PATCH — sort_order만 업데이트 (쿼터 순서 변경) */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "No team" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) {
    return NextResponse.json({ error: PERMISSION_ERROR }, { status: 403 });
  }

  const { id } = await params;
  const { sort_order } = await req.json();

  const { error } = await supabaseAdmin
    .from("position_assignments")
    .update({ sort_order })
    .eq("id", id)
    .eq("team_id", teamId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "No team" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) {
    return NextResponse.json({ error: PERMISSION_ERROR }, { status: 403 });
  }

  const { id } = await params;
  const { error } = await supabaseAdmin
    .from("position_assignments")
    .delete()
    .eq("id", id)
    .eq("team_id", teamId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
