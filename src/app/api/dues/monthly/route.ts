import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam } from "@/lib/team";
import { parsePositionDiscount, resolveDuesAmount } from "@/lib/duesAmount";
import { effectiveSport } from "@/lib/sports";

// GET /api/dues/monthly?month=2026-06
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);

  const [year, mon] = month.split("-").map(Number);
  const startDate = `${year}-${String(mon).padStart(2, "0")}-01`;
  const next = new Date(year, mon, 1);
  const endDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;

  // 1차 병렬 조회
  const [
    { data: teamMembers },
    { data: duesSettings },
    { data: memberSettings },
    { data: dueData },
    { data: expenses },
    { data: incomeList },
    { data: teamRows },
  ] = await Promise.all([
    supabaseAdmin.from("team_members").select("id, user_id, name, left_at, position_1st, position_2nd").eq("team_id", teamId).eq("is_mercenary", false),
    supabaseAdmin.from("dues_settings").select("*").eq("team_id", teamId).maybeSingle(),
    supabaseAdmin.from("team_member_dues_settings").select("*").eq("team_id", teamId),
    supabaseAdmin
      .from("dues")
      .select("*")
      .eq("team_id", teamId)
      .gte("due_date", startDate)
      .lt("due_date", endDate)
      .maybeSingle(),
    supabaseAdmin.from("dues_expenses").select("*").eq("team_id", teamId).order("used_at", { ascending: false }),
    supabaseAdmin.from("dues_income").select("*").eq("team_id", teamId).order("received_at", { ascending: false }),
    supabaseAdmin.from("teams").select("sport").eq("id", teamId).limit(1),
  ]);

  const defaultAmount = duesSettings?.default_amount ?? 0;
  const positionDiscount = parsePositionDiscount(duesSettings);
  const sport = effectiveSport(teamRows?.[0]?.sport);
  const due = dueData ?? null;

  // 이달 납부 기록
  let payments: { user_id: string | null; member_id: string | null; amount: number; paid_at: string }[] = [];
  if (due) {
    const { data: p } = await supabaseAdmin
      .from("dues_payments")
      .select("*")
      .eq("dues_id", due.id);
    payments = p ?? [];
  }

  // 전체 팀 납부 합계 (잔액 계산용) - team_id 기준으로 필터
  const { data: teamDueIds } = await supabaseAdmin
    .from("dues")
    .select("id")
    .eq("team_id", teamId);

  const dueIds = (teamDueIds ?? []).map((d) => d.id);
  const { data: allPayments } =
    dueIds.length > 0
      ? await supabaseAdmin.from("dues_payments").select("amount").in("dues_id", dueIds)
      : { data: [] };

  // 사용자 이름 조회 (계정 있는 멤버만)
  const linkedUserIds = (teamMembers ?? []).filter(m => m.user_id).map(m => m.user_id as string);
  const expenseCreatorIds = (expenses ?? []).map((e) => e.created_by).filter(Boolean);
  const allUserIds = [...new Set([...linkedUserIds, ...expenseCreatorIds])];

  const { data: usersData } =
    allUserIds.length > 0
      ? await supabaseAdmin.from("users").select("id, name").in("id", allUserIds)
      : { data: [] };

  const userMap: Record<string, string> = {};
  (usersData ?? []).forEach((u) => { userMap[u.id] = u.name; });

  // 같은 user_id로 가입·탈퇴를 반복한 이력이 team_members에 여러 행으로 남아있을 수 있음 —
  // user_id당 1행만 남기고 나머지는 제거 (안 그러면 아래 "강퇴 멤버 중 납부기록 있으면 표시" 로직에서
  // 과거 이력 행 전부가 같은 납부 1건을 중복으로 표시하게 됨). 활성 행이 있으면 그걸 우선 사용.
  const dedupedTeamMembers = (() => {
    const seen = new Set<string>();
    const sorted = [...(teamMembers ?? [])].sort((a, b) => (a.left_at ? 1 : 0) - (b.left_at ? 1 : 0));
    return sorted.filter((tm) => {
      if (!tm.user_id) return true; // 계정 없는 수동 멤버는 id 자체가 고유 식별자
      if (seen.has(tm.user_id)) return false;
      seen.add(tm.user_id);
      return true;
    });
  })();

  // 팀원별 상태 + 납부 현황 조합
  // - 활성 멤버(left_at IS NULL): 항상 표시
  // - 강퇴 멤버(left_at IS NOT NULL): 해당 월 납부 기록 있을 때만 표시
  const members = dedupedTeamMembers
    .filter((tm) => {
      if (!tm.left_at) return true; // 활성 멤버
      // 강퇴 멤버: 이달 납부 기록 있을 때만 표시
      const hasPaid = !tm.user_id
        ? payments.some((p) => p.member_id === tm.id)
        : payments.some((p) => p.user_id === tm.user_id);
      return hasPaid;
    })
    .map((tm) => {
      const isManual = !tm.user_id;
      const isFormer = !!tm.left_at;
      const setting = !isManual && !isFormer ? (memberSettings ?? []).find((m) => m.user_id === tm.user_id) : null;
      const payment = isManual
        ? payments.find((p) => p.member_id === tm.id)
        : payments.find((p) => p.user_id === tm.user_id);
      const { amount: effectiveAmount, source } = resolveDuesAmount({
        defaultAmount,
        customAmount: setting?.custom_amount,
        position1: tm.position_1st,
        position2: tm.position_2nd,
        discount: positionDiscount,
      });
      const displayName = tm.user_id ? (userMap[tm.user_id] ?? tm.name) : tm.name;
      return {
        user_id: tm.user_id,
        member_id: tm.id,
        name: displayName,
        is_manual: isManual,
        is_former: isFormer,
        status: setting?.status ?? null,
        custom_amount: setting?.custom_amount ?? null,
        effective_amount: effectiveAmount,
        position_discounted: source === "position", // 포지션 우대로 금액이 정해진 팀원
        paid: !!payment,
        paid_at: payment?.paid_at ?? null,
        payment_amount: payment?.amount ?? null,
      };
    });

  // 지출 + 작성자 이름
  const enrichedExpenses = (expenses ?? []).map((e) => ({
    ...e,
    created_by_name: e.created_by ? (userMap[e.created_by] ?? null) : null,
  }));

  // 기타 수입 + 작성자 이름
  const enrichedIncome = (incomeList ?? []).map((inc) => ({
    ...inc,
    created_by_name: inc.created_by ? (userMap[inc.created_by] ?? null) : null,
  }));

  // 잔액 계산
  const initialBalance = duesSettings?.initial_balance ?? 0;
  const totalCollected = (allPayments ?? []).reduce((s, p) => s + p.amount, 0);
  const totalExpenses = (expenses ?? []).reduce((s, e) => s + e.amount, 0);
  const totalIncome = (incomeList ?? []).reduce((s, inc) => s + inc.amount, 0);

  return NextResponse.json({
    due,
    default_amount: defaultAmount,
    sport,
    position_discount: positionDiscount,
    members,
    expenses: enrichedExpenses,
    income: enrichedIncome,
    summary: {
      initial_balance: initialBalance,
      total_collected: totalCollected,
      total_income: totalIncome,
      total_expenses: totalExpenses,
      balance: initialBalance + totalCollected + totalIncome - totalExpenses,
    },
  });
}
