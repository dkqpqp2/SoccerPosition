import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage } from "@/lib/team";
import { DAILY_LIMIT, UNLIMITED_TEAM_ID, kstDateString } from "@/lib/tacticsAi";
import { normalizeView } from "@/lib/tacticsBoard";
import { buildPolishPrompt, cleanPolished } from "@/lib/tacticsPolish";
import Anthropic from "@anthropic-ai/sdk";

// POST - 감독·코치가 쓴 전술 설명을 선수가 읽기 쉬운 글로 다듬는다(저장은 안 하고 다듬은 글만 돌려줌)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  const role = await getUserRole(userId, teamId);
  if (!canManage(role)) return NextResponse.json({ error: "권한이 없어요" }, { status: 403 });

  const { data: board } = await supabaseAdmin
    .from("tactics_boards")
    .select("id, title, formation_name, view, tokens, arrows")
    .eq("id", id)
    .eq("team_id", teamId)
    .single();
  if (!board) return NextResponse.json({ error: "전술판을 찾을 수 없어요" }, { status: 404 });

  const body = await req.json();
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length < 5) return NextResponse.json({ error: "다듬을 설명을 먼저 5자 이상 써 주세요." }, { status: 400 });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI 기능이 설정되지 않았어요." }, { status: 500 });

  // 아직 저장하지 않은 수정도 반영하려고 화면의 말·화살표를 받되, 없으면 저장된 값을 쓴다. 어느 쪽이든 AI에 보내는 글자 수는 buildPolishPrompt가 제한한다.
  const tokens = Array.isArray(body.tokens) ? body.tokens : Array.isArray(board.tokens) ? board.tokens : [];
  const arrows = Array.isArray(body.arrows) ? body.arrows : Array.isArray(board.arrows) ? board.arrows : [];

  // 비용 폭주 방지: AI 추천과 같은 하루 호출 횟수를 DB에서 원자적으로 증가시킨다
  const today = kstDateString();
  const limit = teamId === UNLIMITED_TEAM_ID ? 999999999 : DAILY_LIMIT;
  const { data: newCount, error: usageError } = await supabaseAdmin.rpc("increment_ai_usage", {
    p_team_id: teamId,
    p_date: today,
    p_limit: limit,
  });
  if (usageError) return NextResponse.json({ error: "요청을 처리하지 못했어요." }, { status: 500 });
  if (newCount === null) {
    return NextResponse.json({ error: `오늘 AI 사용 횟수를 다 사용했어요 (하루 ${DAILY_LIMIT}회). 내일 다시 시도해주세요.` }, { status: 429 });
  }

  const prompt = buildPolishPrompt({
    title: board.title,
    formation: board.formation_name,
    view: normalizeView(board.view),
    text,
    tokens,
    arrows,
  });

  try {
    const anthropic = new Anthropic({ apiKey });
    const completion = await anthropic.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 3000,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: prompt }],
    });
    const textBlock = completion.content.find((b): b is Anthropic.TextBlock => b.type === "text");
    const polished = cleanPolished(textBlock?.text);
    if (!polished) throw new Error("empty response");
    return NextResponse.json({ text: polished });
  } catch (e) {
    // 실패한 호출은 할당량에서 제외 (최선 노력)
    await supabaseAdmin.rpc("decrement_ai_usage", { p_team_id: teamId, p_date: today }).then(() => {}, () => {});
    console.error("Claude tactics ai-polish error:", e instanceof Error ? e.message : String(e));
    return NextResponse.json({ error: "AI 다듬기에 실패했어요. 다시 시도해주세요." }, { status: 500 });
  }
}
