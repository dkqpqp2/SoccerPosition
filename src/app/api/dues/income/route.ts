import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManageDues } from "@/lib/team";

// POST - 기타 수입 추가 (벌금, 찬조금 등)
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManageDues(role)) return NextResponse.json({ error: "관리자 또는 총무만 추가할 수 있습니다" }, { status: 403 });

  const { title, amount, category, received_at, memo, from_photo } = await req.json();
  if (!title?.trim()) return NextResponse.json({ error: "제목은 필수입니다" }, { status: 400 });
  if (!amount || amount <= 0) return NextResponse.json({ error: "금액을 입력해주세요" }, { status: 400 });
  if (!received_at) return NextResponse.json({ error: "날짜를 입력해주세요" }, { status: 400 });

  // 입금 내역 사진에서 기록할 때: 같은 사진을 두 번 올려도 수입이 두 번 쌓이지 않게,
  // 날짜·금액·제목이 모두 같은 수입이 이미 있으면 새로 만들지 않고 409로 알려준다
  if (from_photo === true) {
    const { data: dup } = await supabaseAdmin
      .from("dues_income")
      .select("id")
      .eq("team_id", teamId)
      .eq("received_at", received_at)
      .eq("amount", amount)
      .eq("title", title.trim())
      .limit(1);
    if (dup && dup.length > 0) {
      return NextResponse.json({ error: "이미 기록돼 있어요", duplicate: true }, { status: 409 });
    }
  }

  const { data, error } = await supabaseAdmin
    .from("dues_income")
    .insert({
      team_id: teamId,
      title: title.trim(),
      amount,
      category: category || "기타",
      received_at,
      memo: memo?.trim() || null,
      created_by: userId,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
