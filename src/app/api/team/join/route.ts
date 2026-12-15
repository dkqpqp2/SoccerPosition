import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserId } from "@/lib/team";
import { recordInviteEvent } from "@/lib/inviteEventLog";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getUserId(session.user.id);
  if (!userId) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { invite_code } = await req.json();
  if (!invite_code) return NextResponse.json({ error: "초대 코드를 입력해주세요" }, { status: 400 });

  // 초대 코드로 팀 찾기
  const { data: team } = await supabaseAdmin
    .from("teams")
    .select("id, name, owner_id")
    .eq("invite_code", invite_code.trim().toLowerCase())
    .single();

  if (!team) return NextResponse.json({ error: "유효하지 않은 초대 코드예요" }, { status: 404 });

  // 내가 만든 팀에 초대 코드로 들어오려는 경우
  if (team.owner_id === userId) {
    return NextResponse.json({ error: "내가 만든 팀이에요" }, { status: 400 });
  }

  // 이미 이 팀에 속해있는지 확인
  const { data: existing } = await supabaseAdmin
    .from("team_users")
    .select("id")
    .eq("team_id", team.id)
    .eq("user_id", userId)
    .single();

  if (existing) {
    // 이미 가입된 팀이면 active만 전환
    await supabaseAdmin
      .from("users")
      .update({ active_team_id: team.id })
      .eq("id", userId);
    return NextResponse.json({ success: true, team_name: team.name });
  }

  // 이미 외부 팀에 가입돼있는지 확인 (내가 소유한 팀은 전부 제외 — 종목별로 여러 팀을 소유할 수 있다)
  const [{ data: ownedTeams }, { data: myTeamUsers }] = await Promise.all([
    supabaseAdmin.from("teams").select("id").eq("owner_id", userId),
    supabaseAdmin.from("team_users").select("team_id").eq("user_id", userId),
  ]);
  const ownedIds = new Set((ownedTeams ?? []).map(t => t.id as string));
  const joinedTeams = (myTeamUsers ?? []).filter(tu => !ownedIds.has(tu.team_id as string));

  if (joinedTeams.length >= 1) {
    await recordInviteEvent(team.id, userId, "blocked"); // 초대받았지만 이미 다른 팀 소속이라 막힌 경우
    return NextResponse.json(
      { error: "이미 다른 팀에 가입돼있어요. 먼저 그 팀을 나가야 해요." },
      { status: 400 }
    );
  }

  // 새 팀에 합류 (초대 링크를 짧은 시간에 두 번 여는 등 동시 요청 대비 23505는 이미 합류된 것으로 간주)
  const { error } = await supabaseAdmin.from("team_users").insert({
    team_id: team.id,
    user_id: userId,
    role: "member",
  });

  if (error && error.code !== "23505") return NextResponse.json({ error: error.message }, { status: 500 });

  // active_team_id를 새 팀으로 전환
  await supabaseAdmin
    .from("users")
    .update({ active_team_id: team.id })
    .eq("id", userId);

  // 유저 정보 + 선호 포지션 가져와서 team_members에 자동 추가
  const { data: userData } = await supabaseAdmin
    .from("users")
    .select("name, display_name, position_1st, position_2nd")
    .eq("id", userId)
    .single();

  const displayName = userData?.display_name || userData?.name || "이름 미설정";

  // 이미 이 team에 user_id로 등록된 멤버가 있는지 확인
  // .maybeSingle()은 중복 행이 이미 있으면 에러를 던지고 "없음"으로 처리돼서 계속 또 추가되는 악순환이 생길 수 있음 — .limit(1)로 방어
  const { data: existingMembers } = await supabaseAdmin
    .from("team_members")
    .select("id, user_id")
    .eq("team_id", team.id)
    .eq("user_id", userId)
    .is("left_at", null)
    .limit(1);

  if (!existingMembers?.length) {
    // 같은 이름의 임의추가 멤버가 있으면 자동 연결 (동명이인으로 중복 등록된 경우 대비, .maybeSingle() 대신 가장 오래된 것 하나만 선택)
    const { data: manualMatches } = await supabaseAdmin
      .from("team_members")
      .select("id")
      .eq("team_id", team.id)
      .eq("name", displayName)
      .is("user_id", null)
      .is("left_at", null)
      .order("created_at", { ascending: true })
      .limit(1);

    const manualMatch = manualMatches?.[0] ?? null;

    if (manualMatch) {
      // 납부 기록 이전: member_id → user_id
      await supabaseAdmin
        .from("dues_payments")
        .update({ user_id: userId, member_id: null })
        .eq("member_id", manualMatch.id);

      // 임의 추가 멤버에 user_id 연결 — 실제 계정으로 합류하는 것이므로 용병 표시는 해제
      await supabaseAdmin
        .from("team_members")
        .update({
          user_id: userId,
          position_1st: userData?.position_1st ?? null,
          position_2nd: userData?.position_2nd ?? null,
          is_mercenary: false,
          is_cafe_mercenary: false,
          referrer: null,
        })
        .eq("id", manualMatch.id);
    } else {
      // 임의추가 멤버 없으면 새로 추가
      // (초대 링크를 짧은 시간에 두 번 여는 등으로 동시에 두 번 요청되면 유니크 인덱스가 두 번째 삽입을 막아줌 — 그 경우는 이미 합류된 것이므로 무시)
      const { error: insertError } = await supabaseAdmin.from("team_members").insert({
        user_id: userId,
        team_id: team.id,
        name: displayName,
        position_1st: userData?.position_1st ?? null,
        position_2nd: userData?.position_2nd ?? null,
        is_mercenary: false,
        is_cafe_mercenary: false,
      });
      if (insertError && insertError.code !== "23505") {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }
    }
  }

  await recordInviteEvent(team.id, userId, "join");
  return NextResponse.json({ success: true, team_name: team.name });
}
