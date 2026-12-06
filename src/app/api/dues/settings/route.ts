import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManageDues } from "@/lib/team";
import { parsePositionDiscount } from "@/lib/duesAmount";
import { positionsFor } from "@/lib/positions";
import { getTeamSport } from "@/lib/uniforms";

// GET - 기본 회비 + 초기 잔액 조회
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const { data } = await supabaseAdmin
    .from("dues_settings")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();

  return NextResponse.json({
    initial_balance: data?.initial_balance ?? 0,
    default_amount: data?.default_amount ?? 0,
    position_discount: parsePositionDiscount(data),
  });
}

// PATCH - 기본 회비 또는 초기 잔액 설정 (관리자 or 총무)
export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManageDues(role)) return NextResponse.json({ error: "권한 없음" }, { status: 403 });

  const body = await req.json();
  const updates: Record<string, unknown> = {};

  if (body.initial_balance !== undefined) updates.initial_balance = body.initial_balance;
  if (body.default_amount !== undefined) updates.default_amount = body.default_amount;

  // 포지션 우대: { position_discount: { positions: string[], amount: number } } 로 켜고, null 로 끈다
  if (body.position_discount !== undefined) {
    const pd = body.position_discount;
    if (pd === null) {
      updates.position_discount_positions = [];
      updates.position_discount_amount = null;
    } else {
      // 이 팀 종목의 포지션만 허용하고, 금액은 0 이상 정수만 받는다
      const allowed = new Set(positionsFor(await getTeamSport(teamId)).map(p => p.value));
      const positions = Array.isArray(pd.positions) ? [...new Set(pd.positions as unknown[])] : [];
      if (positions.length === 0 || positions.length > allowed.size || !positions.every(p => typeof p === "string" && allowed.has(p))) {
        return NextResponse.json({ error: "우대할 포지션을 한 개 이상 골라 주세요" }, { status: 400 });
      }
      if (!Number.isInteger(pd.amount) || pd.amount < 0 || pd.amount > 10_000_000) {
        return NextResponse.json({ error: "금액은 0원 이상으로 입력해 주세요 (0원이면 면제)" }, { status: 400 });
      }
      updates.position_discount_positions = positions;
      updates.position_discount_amount = pd.amount;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "변경할 값이 없습니다" }, { status: 400 });
  }

  updates.updated_at = new Date().toISOString();

  const { data, error } = await supabaseAdmin
    .from("dues_settings")
    .upsert({ team_id: teamId, ...updates }, { onConflict: "team_id" })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
