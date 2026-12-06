import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManageDues } from "@/lib/team";
import { parsePositionDiscount, resolveDuesAmount } from "@/lib/duesAmount";

function getMonthRange(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const startDate = `${year}-${String(mon).padStart(2, "0")}-01`;
  const next = new Date(year, mon, 1);
  const endDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
  return { startDate, endDate, year, mon };
}

const MONTH_NAMES = ["1월","2월","3월","4월","5월","6월","7월","8월","9월","10월","11월","12월"];

// POST - 납부 처리 (dues 자동 생성 포함)
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManageDues(role)) return NextResponse.json({ error: "관리자 또는 총무만 처리할 수 있습니다" }, { status: 403 });

  const { month, user_id: targetUserId, is_manual } = await req.json();
  if (!month || !targetUserId) return NextResponse.json({ error: "month, user_id 필요" }, { status: 400 });

  // targetUserId가 실제 이 팀 소속인지 검증 (is_manual이면 team_members.id, 아니면 team_members.user_id)
  // 중복/과거 team_members 행 대비 left_at 필터 + .limit(1)로 조회 (.maybeSingle()은 2건 이상이면 에러를 던짐)
  const { data: targetMembers } = is_manual
    ? await supabaseAdmin.from("team_members").select("id, position_1st, position_2nd").eq("id", targetUserId).eq("team_id", teamId).is("left_at", null).limit(1)
    : await supabaseAdmin.from("team_members").select("id, position_1st, position_2nd").eq("user_id", targetUserId).eq("team_id", teamId).is("left_at", null).limit(1);
  if (!targetMembers?.length) return NextResponse.json({ error: "팀원을 찾을 수 없어요" }, { status: 404 });

  const { startDate, endDate, year, mon } = getMonthRange(month);

  // 항상 최신 기본 회비 조회
  const { data: settings } = await supabaseAdmin
    .from("dues_settings")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();
  const currentDefault = settings?.default_amount ?? 0;

  // 이 달의 dues 찾기 (없으면 자동 생성)
  const { data: existingRows } = await supabaseAdmin
    .from("dues")
    .select("id, amount")
    .eq("team_id", teamId)
    .gte("due_date", startDate)
    .lt("due_date", endDate)
    .order("created_at", { ascending: true })
    .limit(1);

  const existing = existingRows?.[0] ?? null;

  let dueId: string;
  const dueAmount = currentDefault; // 항상 최신 default_amount 사용

  if (existing) {
    dueId = existing.id;
    // dues.amount가 현재 기본 회비와 다르면 동기화 (초기화 후 재설정 케이스)
    if (existing.amount !== currentDefault) {
      await supabaseAdmin
        .from("dues")
        .update({ amount: currentDefault })
        .eq("id", existing.id);
    }
  } else {
    // 신규 생성 — 동시에 두 요청이 같은 달을 신규 생성하려 하면 유니크 인덱스가 막아줌(23505)
    const { data: newDue, error: dueErr } = await supabaseAdmin
      .from("dues")
      .insert({
        team_id: teamId,
        title: `${year}년 ${MONTH_NAMES[mon - 1]} 회비`,
        amount: currentDefault,
        due_date: startDate,
        status: "active",
        created_by: userId,
      })
      .select()
      .single();

    if (dueErr?.code === "23505") {
      // 다른 동시 요청이 먼저 생성함 — 그 항목을 다시 조회해서 사용
      const { data: raceWinner } = await supabaseAdmin
        .from("dues")
        .select("id")
        .eq("team_id", teamId)
        .gte("due_date", startDate)
        .lt("due_date", endDate)
        .order("created_at", { ascending: true })
        .limit(1);
      if (!raceWinner?.[0]) return NextResponse.json({ error: "dues 생성 실패" }, { status: 500 });
      dueId = raceWinner[0].id;
    } else if (dueErr || !newDue) {
      return NextResponse.json({ error: "dues 생성 실패" }, { status: 500 });
    } else {
      dueId = newDue.id;
    }
  }

  // 이 멤버의 실제 납부 금액 (개인 설정 > 포지션 우대 > 기본 금액) - 임의 추가 멤버는 개인 설정 없음
  let customAmount: number | null = null;
  if (!is_manual) {
    const { data: memberSetting } = await supabaseAdmin
      .from("team_member_dues_settings")
      .select("custom_amount")
      .eq("team_id", teamId)
      .eq("user_id", targetUserId)
      .maybeSingle();
    customAmount = memberSetting?.custom_amount ?? null;
  }
  const { amount } = resolveDuesAmount({
    defaultAmount: dueAmount,
    customAmount,
    position1: targetMembers[0].position_1st,
    position2: targetMembers[0].position_2nd,
    discount: parsePositionDiscount(settings),
  });

  let payError;
  if (is_manual) {
    // 임의 추가 멤버: member_id 컬럼 사용
    // partial index는 onConflict upsert가 안 되므로 수동 체크 (동시 요청 대비 23505 처리 포함)
    const { data: existing } = await supabaseAdmin
      .from("dues_payments")
      .select("id")
      .eq("dues_id", dueId)
      .eq("member_id", targetUserId)
      .maybeSingle();
    if (existing) {
      const { error } = await supabaseAdmin
        .from("dues_payments")
        .update({ amount, recorded_by: userId })
        .eq("id", existing.id);
      payError = error;
    } else {
      const { error: insertErr } = await supabaseAdmin
        .from("dues_payments")
        .insert({ dues_id: dueId, member_id: targetUserId, amount, recorded_by: userId });
      if (insertErr?.code === "23505") {
        // 동시 요청이 먼저 생성함 — update로 전환
        const { error } = await supabaseAdmin
          .from("dues_payments")
          .update({ amount, recorded_by: userId })
          .eq("dues_id", dueId)
          .eq("member_id", targetUserId);
        payError = error;
      } else {
        payError = insertErr;
      }
    }
  } else {
    // 계정 있는 멤버: user_id 컬럼 사용
    const { error } = await supabaseAdmin
      .from("dues_payments")
      .upsert(
        { dues_id: dueId, user_id: targetUserId, amount, recorded_by: userId },
        { onConflict: "dues_id,user_id" }
      );
    payError = error;
  }

  if (payError) return NextResponse.json({ error: payError.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

// DELETE - 납부 취소
export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManageDues(role)) return NextResponse.json({ error: "관리자 또는 총무만 처리할 수 있습니다" }, { status: 403 });

  const { month, user_id: targetUserId, is_manual } = await req.json();
  if (!month || !targetUserId) return NextResponse.json({ error: "month, user_id 필요" }, { status: 400 });

  // targetUserId가 실제 이 팀 소속인지 검증 (is_manual이면 team_members.id, 아니면 team_members.user_id)
  const { data: targetMembers } = is_manual
    ? await supabaseAdmin.from("team_members").select("id").eq("id", targetUserId).eq("team_id", teamId).limit(1)
    : await supabaseAdmin.from("team_members").select("id").eq("user_id", targetUserId).eq("team_id", teamId).limit(1);
  if (!targetMembers?.length) return NextResponse.json({ error: "팀원을 찾을 수 없어요" }, { status: 404 });

  const { startDate, endDate } = getMonthRange(month);

  const { data: due } = await supabaseAdmin
    .from("dues")
    .select("id")
    .eq("team_id", teamId)
    .gte("due_date", startDate)
    .lt("due_date", endDate)
    .maybeSingle();

  if (!due) return NextResponse.json({ success: true }); // 이미 없음

  let delError;
  if (is_manual) {
    const { error } = await supabaseAdmin
      .from("dues_payments")
      .delete()
      .eq("dues_id", due.id)
      .eq("member_id", targetUserId);
    delError = error;
  } else {
    const { error } = await supabaseAdmin
      .from("dues_payments")
      .delete()
      .eq("dues_id", due.id)
      .eq("user_id", targetUserId);
    delError = error;
  }

  if (delError) return NextResponse.json({ error: delError.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
