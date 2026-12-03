import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, isOwner } from "@/lib/team";
import { normalizeSport } from "@/lib/sports";

/** PUT /api/team/sport { sport } — 팀 종목을 정하거나 바꾼다 (팀장만, 데이터는 지우지 않는다) */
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

  const { error } = await supabaseAdmin.from("teams").update({ sport }).eq("id", teamId);
  if (error) {
    console.error("team sport update error:", error.message);
    return NextResponse.json({ error: "종목을 저장하지 못했어요. 다시 시도해주세요." }, { status: 500 });
  }
  return NextResponse.json({ sport });
}
