import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserId } from "@/lib/team";
import { normalizeSport } from "@/lib/sports";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getUserId(session.user.id);
  if (!userId) return NextResponse.json([], { status: 200 });

  // 내가 속한 모든 팀 + 역할 + active 여부
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("active_team_id")
    .eq("id", userId)
    .single();

  // 시작 팀은 따로 읽는다 — 컬럼이 아직 없어도 팀 목록은 정상으로 나오게
  const { data: defaultRows } = await supabaseAdmin
    .from("users")
    .select("default_team_id")
    .eq("id", userId)
    .limit(1);
  const defaultTeamId = (defaultRows?.[0] as { default_team_id?: string | null } | undefined)?.default_team_id ?? null;

  const { data: teamUsers } = await supabaseAdmin
    .from("team_users")
    .select("role, team_id, teams(id, name, color, logo_url, owner_id, sport)")
    .eq("user_id", userId);

  const teams = (teamUsers ?? []).map((tu) => {
    const t = (Array.isArray(tu.teams) ? tu.teams[0] : tu.teams) as { id: string; name: string; color: string; logo_url: string | null; owner_id: string; sport: string | null } | null;
    return {
      id: t?.id,
      name: t?.name,
      color: t?.color,
      logo_url: t?.logo_url ?? null,
      sport: normalizeSport(t?.sport),
      role: tu.role,
      is_mine: t?.owner_id === userId,
      is_active: t?.id === user?.active_team_id,
      is_default: !!defaultTeamId && t?.id === defaultTeamId,
    };
  });

  return NextResponse.json(teams);
}
