import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserId } from "@/lib/team";

// POST /api/team/default { team_id: string | null } - 앱을 켤 때 먼저 보여줄 시작 팀 설정(null이면 해제)
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getUserId(session.user.id);
  if (!userId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  let body: { team_id?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "잘못된 요청이에요" }, { status: 400 }); }
  const teamId = body.team_id;
  if (teamId !== null && typeof teamId !== "string") {
    return NextResponse.json({ error: "team_id가 필요해요" }, { status: 400 });
  }

  if (teamId !== null) {
    // 내가 속한 팀만 시작 팀으로 지정할 수 있다 (team_users는 .limit(1)로 확인)
    const { data: rows } = await supabaseAdmin
      .from("team_users")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .limit(1);
    if (!rows || rows.length === 0) return NextResponse.json({ error: "소속된 팀이 아니에요" }, { status: 403 });
  }

  const { error } = await supabaseAdmin.from("users").update({ default_team_id: teamId }).eq("id", userId);
  if (error) return NextResponse.json({ error: "시작 팀을 저장하지 못했어요" }, { status: 500 });

  return NextResponse.json({ success: true, default_team_id: teamId });
}
