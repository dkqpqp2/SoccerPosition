import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam } from "@/lib/team";
import { buildPositionHistory } from "@/lib/assignPreference";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ROWS = 300; // 최근 저장한 배정 300쿼터까지만 본다

// 선수별·자리별로 몇 쿼터 뛰었는지 (포지션 배정의 적합도 점수에 쓴다). 이름은 내려주지 않고 id와 횟수만.
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { teamId } = await getUserAndTeam(session.user.id);
  if (!teamId) return NextResponse.json({});

  const exclude = new URL(req.url).searchParams.get("exclude");

  const { data, error } = await supabaseAdmin
    .from("position_assignments")
    .select("id, formation_slots, result")
    .eq("team_id", teamId)
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS);
  if (error) return NextResponse.json({ error: "불러오지 못했어요." }, { status: 500 });

  return NextResponse.json(buildPositionHistory(data ?? [], exclude && UUID.test(exclude) ? exclude : null));
}
