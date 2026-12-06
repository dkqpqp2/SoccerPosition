import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole } from "@/lib/team";
import { parsePositionDiscount, resolveDuesAmount } from "@/lib/duesAmount";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (role !== "owner" && role !== "treasurer") {
    return NextResponse.json({ error: "권한이 없습니다" }, { status: 403 });
  }

  const { month } = await req.json();
  if (!month) return NextResponse.json({ error: "month is required" }, { status: 400 });

  const [year, mon] = month.split("-").map(Number);
  const startDate = `${year}-${String(mon).padStart(2, "0")}-01`;
  const next = new Date(year, mon, 1);
  const endDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;

  // 이달 dues 레코드 조회
  const { data: due } = await supabaseAdmin
    .from("dues")
    .select("id")
    .eq("team_id", teamId)
    .gte("due_date", startDate)
    .lt("due_date", endDate)
    .maybeSingle();

  // 활성 정규 팀원 (user_id 있는 사람만)
  const { data: teamMembers } = await supabaseAdmin
    .from("team_members")
    .select("user_id, position_1st, position_2nd")
    .eq("team_id", teamId)
    .eq("is_mercenary", false)
    .is("left_at", null)
    .not("user_id", "is", null);

  if (!teamMembers?.length) return NextResponse.json({ sent: 0 });

  // 납부 완료한 user_id 목록
  let paidUserIds: Set<string> = new Set();
  if (due) {
    const { data: payments } = await supabaseAdmin
      .from("dues_payments")
      .select("user_id")
      .eq("dues_id", due.id)
      .not("user_id", "is", null);
    (payments ?? []).forEach(p => { if (p.user_id) paidUserIds.add(p.user_id); });
  }

  const unpaid = teamMembers.filter(m => !paidUserIds.has(m.user_id as string));

  if (!unpaid.length) return NextResponse.json({ sent: 0 });

  // 기본 회비 금액 + 포지션 우대 + 팀원 개인 회비
  const [{ data: settings }, { data: memberSettings }] = await Promise.all([
    supabaseAdmin.from("dues_settings").select("*").eq("team_id", teamId).maybeSingle(),
    supabaseAdmin.from("team_member_dues_settings").select("user_id, custom_amount").eq("team_id", teamId),
  ]);

  const defaultAmount = settings?.default_amount ?? 0;
  const discount = parsePositionDiscount(settings);
  const monthLabel = `${year}년 ${mon}월`;

  // 사람마다 낼 금액이 다르다. 포지션 우대로 0원(면제)인 사람에게는 납부 요청을 보내지 않는다
  const targets = unpaid
    .map(m => {
      const custom = (memberSettings ?? []).find(s => s.user_id === m.user_id)?.custom_amount;
      const r = resolveDuesAmount({ defaultAmount, customAmount: custom, position1: m.position_1st, position2: m.position_2nd, discount });
      return { uid: m.user_id as string, ...r };
    })
    .filter(t => !(t.source === "position" && t.amount === 0));

  if (!targets.length) return NextResponse.json({ sent: 0 });

  const notifications = targets.map(({ uid, amount }) => ({
    user_id: uid,
    team_id: teamId,
    type: "dues_request",
    title: "💰 회비 납부 요청",
    body: `${monthLabel} 회비${amount > 0 ? `(${amount.toLocaleString("ko-KR")}원)` : ""}가 아직 납부되지 않았어요.`,
    link: "/dues",
    is_read: false,
  }));

  await supabaseAdmin.from("notifications").insert(notifications);

  return NextResponse.json({ sent: targets.length });
}
