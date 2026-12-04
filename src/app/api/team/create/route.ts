import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserId } from "@/lib/team";
import { normalizeSport } from "@/lib/sports";

const MAX_OWNED_TEAMS = 5; // 한 계정이 소유할 수 있는 팀 수 (남용 방지)
const MAX_NAME = 30;

/**
 * POST /api/team/create { name, sport } — 종목별로 팀을 새로 만든다. 만든 팀이 바로 활성 팀이 된다.
 * 처음 로그인할 때 자동 생성되는 "우리팀"과 같은 절차(teams → team_users → team_members → active_team_id).
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getUserId(session.user.id);
  if (!userId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "팀 이름을 적어 주세요." }, { status: 400 });
  if (name.length > MAX_NAME) return NextResponse.json({ error: `팀 이름은 ${MAX_NAME}자까지 쓸 수 있어요.` }, { status: 400 });
  // 허용 목록 밖의 값(농구 등 준비 중인 종목 포함)은 먼저 막는다
  const sport = normalizeSport(body?.sport);
  if (!sport) return NextResponse.json({ error: "고를 수 없는 종목이에요." }, { status: 400 });

  const { data: owned, error: ownedError } = await supabaseAdmin.from("teams").select("id").eq("owner_id", userId);
  if (ownedError) return NextResponse.json({ error: "팀을 만들지 못했어요. 다시 시도해주세요." }, { status: 500 });
  if ((owned ?? []).length >= MAX_OWNED_TEAMS) {
    return NextResponse.json({ error: `팀은 최대 ${MAX_OWNED_TEAMS}개까지 만들 수 있어요.` }, { status: 409 });
  }

  const { data: userRows } = await supabaseAdmin
    .from("users")
    .select("name, display_name, position_1st, position_2nd")
    .eq("id", userId)
    .limit(1);
  const u = userRows?.[0];
  const memberName = (u?.display_name as string | null) || (u?.name as string | null) || "이름 미설정";

  const { data: team, error: teamError } = await supabaseAdmin
    .from("teams")
    .insert({ name, color: "#16a34a", owner_id: userId, sport })
    .select("id")
    .single();
  if (teamError || !team) {
    console.error("team create error:", teamError?.message);
    return NextResponse.json({ error: "팀을 만들지 못했어요. 다시 시도해주세요." }, { status: 500 });
  }

  // 이후 단계가 실패하면 만든 것을 되돌린다(주인 없는 팀이 남지 않게)
  const rollback = async () => {
    await supabaseAdmin.from("team_members").delete().eq("team_id", team.id);
    await supabaseAdmin.from("team_users").delete().eq("team_id", team.id);
    await supabaseAdmin.from("teams").delete().eq("id", team.id);
  };

  const { error: tuError } = await supabaseAdmin.from("team_users").insert({ team_id: team.id, user_id: userId, role: "owner" });
  if (tuError) { await rollback(); return NextResponse.json({ error: "팀을 만들지 못했어요. 다시 시도해주세요." }, { status: 500 }); }

  const { error: tmError } = await supabaseAdmin.from("team_members").insert({
    team_id: team.id,
    user_id: userId,
    name: memberName,
    // 선호 포지션은 축구 코드라서 축구 팀에만 가져온다(야구에서는 같은 코드가 다른 뜻)
    position_1st: sport === "soccer" ? (u?.position_1st ?? null) : null,
    position_2nd: sport === "soccer" ? (u?.position_2nd ?? null) : null,
    is_mercenary: false,
    is_cafe_mercenary: false,
  });
  if (tmError) { await rollback(); return NextResponse.json({ error: "팀을 만들지 못했어요. 다시 시도해주세요." }, { status: 500 }); }

  const { error: activeError } = await supabaseAdmin.from("users").update({ active_team_id: team.id }).eq("id", userId);
  if (activeError) { await rollback(); return NextResponse.json({ error: "팀을 만들지 못했어요. 다시 시도해주세요." }, { status: 500 }); }

  return NextResponse.json({ id: team.id, name, sport }, { status: 201 });
}
