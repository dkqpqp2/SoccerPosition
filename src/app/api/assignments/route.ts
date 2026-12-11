import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage, sanitizeResult, sanitizeBackups, sanitizeAttendingMembersForTeam } from "@/lib/team";
import { sortAssignmentsForImport, kstToday } from "@/lib/assignmentImport";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json([], { status: 200 });

  const { searchParams } = new URL(req.url);
  const matchId = searchParams.get("matchId");
  const all = searchParams.get("all");

  let query = supabaseAdmin
    .from("position_assignments")
    .select("*, matches(title, match_date)")
    .eq("team_id", teamId)
    .order(all ? "created_at" : "session_name", { ascending: !all });

  if (all) {
    // 전체 세션 조회 (전술판 "배정 불러오기" 등에서 사용) — match 유무 상관없이 전부
  } else if (matchId) {
    query = query.eq("match_id", matchId);
  } else {
    query = query.is("match_id", null);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (all) {
    // "불러오기"용 전체 조회: 지난 경기의 배정도 포함한다(경기 뒤에 그 배정으로 전술판을 만들 수 있게).
    // 앞으로 있을 경기가 위, 그 아래로 최근 순, 최대 50개
    return NextResponse.json(sortAssignmentsForImport(data ?? [], kstToday()));
  }

  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) {
    return NextResponse.json({ error: "포지션 배정 권한이 없어요. 팀장 또는 부팀장만 가능해요." }, { status: 403 });
  }

  const { session_name, formation_name, formation_id, formation_slots, result, backups, match_id, attending_members } = await req.json();

  // 같은 경기(또는 같은 팀)에서 중복 이름 방지
  const dupQuery = supabaseAdmin
    .from("position_assignments")
    .select("id")
    .eq("team_id", teamId)
    .eq("session_name", session_name.trim());
  if (match_id) dupQuery.eq("match_id", match_id);
  else          dupQuery.is("match_id", null);
  const { data: dup } = await dupQuery.limit(1);
  if (dup && dup.length > 0) {
    return NextResponse.json({ error: `"${session_name}" 이름이 이미 있어요. 다른 이름을 사용해주세요.` }, { status: 409 });
  }

  // result에 담긴 member id가 실제 이 팀 소속인지 검증 — 아니면 미배정(null) 처리
  const safeResult = await sanitizeResult(result, teamId);
  const safeBackups = await sanitizeBackups(backups, teamId);

  const { data, error } = await supabaseAdmin
    .from("position_assignments")
    .insert({ user_id: userId, team_id: teamId, session_name: session_name.trim(), formation_name, formation_id, formation_slots, result: safeResult, backups: safeBackups, match_id, attending_members: await sanitizeAttendingMembersForTeam(attending_members, teamId) })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 배정 생성 시 자동으로 알리지 않음 — 관리자급이 "배정 알리기" 버튼을 눌러야 해당 쿼터만 알림 발송됨
  // (POST /api/assignments/[id]/notify 참고)

  return NextResponse.json(data);
}
