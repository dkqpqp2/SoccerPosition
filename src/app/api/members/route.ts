import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage, canEditJersey, isValidJerseyNumber, MAX_JERSEY_NUMBER } from "@/lib/team";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { teamId } = await getUserAndTeam(session.user.id);
  if (!teamId) return NextResponse.json([], { status: 200 });

  const { data, error } = await supabaseAdmin
    .from("team_members")
    .select("*")
    .eq("team_id", teamId)
    .is("left_at", null)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // user_id 있는 멤버의 birth_year를 users 테이블에서 가져와 병합
  const userIds = (data ?? []).filter(m => m.user_id).map(m => m.user_id as string);
  const birthYearMap: Record<string, number | null> = {};
  if (userIds.length > 0) {
    const { data: usersData } = await supabaseAdmin
      .from("users")
      .select("id, birth_year")
      .in("id", userIds);
    usersData?.forEach(u => { birthYearMap[u.id] = u.birth_year ?? null; });
  }

  return NextResponse.json(
    (data ?? []).map(m => ({
      ...m,
      birth_year: m.user_id ? (birthYearMap[m.user_id] ?? null) : null,
    }))
  );
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) {
    return NextResponse.json({ error: "권한이 없어요" }, { status: 403 });
  }

  const { name, position_1st, position_2nd, jersey_number, is_mercenary, is_cafe_mercenary, referrer } = await req.json();
  if (!name) return NextResponse.json({ error: "이름을 입력해주세요" }, { status: 400 });

  if (jersey_number !== undefined && !canEditJersey(role)) {
    return NextResponse.json({ error: "등번호는 팀장과 회장만 입력할 수 있어요" }, { status: 403 });
  }
  if (jersey_number !== undefined && jersey_number !== null && !isValidJerseyNumber(jersey_number)) {
    return NextResponse.json({ error: `등번호는 0~${MAX_JERSEY_NUMBER} 사이의 숫자로 입력해주세요` }, { status: 400 });
  }

  if (jersey_number !== undefined && jersey_number !== null) {
    const { data: conflict } = await supabaseAdmin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("jersey_number", jersey_number)
      .is("left_at", null)
      .maybeSingle();

    if (conflict) {
      return NextResponse.json({ error: `이미 팀 안에 등번호 ${jersey_number}번을 쓰는 선수가 있어요.` }, { status: 409 });
    }
  }

  // 임의 추가 멤버는 user_id = null (계정 없음)
  const { data, error } = await supabaseAdmin
    .from("team_members")
    .insert({ user_id: null, team_id: teamId, name, position_1st, position_2nd, jersey_number: jersey_number ?? null, is_mercenary: !!is_mercenary, is_cafe_mercenary: !!is_cafe_mercenary, referrer: is_mercenary && !is_cafe_mercenary ? (referrer || null) : null })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
