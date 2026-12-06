import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserId } from "@/lib/team";

// POST /api/team/start - 앱을 새로 켰을 때 한 번 호출. 시작 팀이 정해져 있으면 현재 팀(active_team_id)을 그 팀으로 되돌린다.
// 응답 { changed }가 true면 화면이 이전 팀 데이터로 그려졌으니 클라이언트가 새로고침해야 한다.
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getUserId(session.user.id);
  if (!userId) return NextResponse.json({ changed: false });

  const { data: user, error } = await supabaseAdmin
    .from("users")
    .select("active_team_id, default_team_id")
    .eq("id", userId)
    .limit(1);
  // 컬럼이 아직 없거나 조회에 실패하면 아무것도 바꾸지 않는다
  if (error || !user || user.length === 0) return NextResponse.json({ changed: false });

  const { active_team_id: activeId, default_team_id: defaultId } = user[0] as { active_team_id: string | null; default_team_id: string | null };
  if (!defaultId) return NextResponse.json({ changed: false });

  // 팀을 나갔다면 시작 팀 설정도 풀어 둔다
  const { data: rows } = await supabaseAdmin
    .from("team_users")
    .select("id")
    .eq("team_id", defaultId)
    .eq("user_id", userId)
    .limit(1);
  if (!rows || rows.length === 0) {
    await supabaseAdmin.from("users").update({ default_team_id: null }).eq("id", userId);
    return NextResponse.json({ changed: false });
  }

  if (activeId === defaultId) return NextResponse.json({ changed: false });

  const { error: updateError } = await supabaseAdmin.from("users").update({ active_team_id: defaultId }).eq("id", userId);
  if (updateError) return NextResponse.json({ changed: false });
  return NextResponse.json({ changed: true });
}
