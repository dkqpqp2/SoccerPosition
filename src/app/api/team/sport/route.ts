import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, isOwner } from "@/lib/team";
import { normalizeSport } from "@/lib/sports";

/**
 * PUT /api/team/sport { sport } — 팀 종목을 정하거나 바꾼다 (팀장만, 데이터는 지우지 않는다).
 * 종목은 팀을 만들 때 정하는 값이다. 이미 정해진 종목은 팀원이 팀장 혼자일 때만(만든 직후 실수 되돌리기) 바꿀 수 있고,
 * 팀원이 있으면 막는다 — 다른 종목은 새 팀을 만들어 팀원을 가져오는 방식으로 쓴다.
 */
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!isOwner(role)) return NextResponse.json({ error: "종목은 팀장만 정할 수 있어요." }, { status: 403 });

  const body = await req.json().catch(() => null);
  const sport = normalizeSport(body?.sport);
  if (!sport) return NextResponse.json({ error: "고를 수 없는 종목이에요." }, { status: 400 });

  const { data: cur } = await supabaseAdmin.from("teams").select("sport").eq("id", teamId).limit(1);
  const currentSport = normalizeSport(cur?.[0]?.sport);
  if (currentSport && currentSport !== sport) {
    const { data: active } = await supabaseAdmin.from("team_members").select("id").eq("team_id", teamId).is("left_at", null).limit(2);
    if ((active ?? []).length > 1) {
      return NextResponse.json({ error: "팀원이 있는 팀은 종목을 바꿀 수 없어요. 다른 종목은 새 팀을 만들어 주세요." }, { status: 409 });
    }
  }

  const { error } = await supabaseAdmin.from("teams").update({ sport }).eq("id", teamId);
  if (error) {
    console.error("team sport update error:", error.message);
    return NextResponse.json({ error: "종목을 저장하지 못했어요. 다시 시도해주세요." }, { status: 500 });
  }
  return NextResponse.json({ sport });
}
