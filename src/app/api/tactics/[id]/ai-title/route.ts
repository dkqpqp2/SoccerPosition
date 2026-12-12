import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage } from "@/lib/team";
import { DAILY_LIMIT, UNLIMITED_TEAM_ID, kstDateString } from "@/lib/tacticsAi";
import { isPressLevel, normalizePress, normalizeView } from "@/lib/tacticsBoard";
import { buildTitlePrompt, parseTitleSuggestions } from "@/lib/tacticsTitle";
import Anthropic from "@anthropic-ai/sdk";

const MAX_ITEMS = 200; // AI에 보내기 전에 말·화살표 개수를 제한

// POST - 감독·코치가 만든 전략(설명·역할 메모·단계 설명)과 적어 둔 제목을 보고 제목 후보를 제안한다(저장은 안 하고 후보만 돌려줌)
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
    .select("id, title, formation_name, view, press_level, description, tokens, arrows")
    .eq("id", id)
    .eq("team_id", teamId)
    .single();
  if (!board) return NextResponse.json({ error: "전술판을 찾을 수 없어요" }, { status: 404 });

  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "요청을 읽지 못했어요." }, { status: 400 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI 기능이 설정되지 않았어요." }, { status: 500 });

  // 아직 저장하지 않은 수정도 반영하려고 화면의 값을 받되, 없으면 저장된 값을 쓴다. AI에 보내는 글자 수는 buildTitlePrompt가 제한한다.
  const tokens = (Array.isArray(body.tokens) ? body.tokens : Array.isArray(board.tokens) ? board.tokens : []).slice(0, MAX_ITEMS);
  const arrows = (Array.isArray(body.arrows) ? body.arrows : Array.isArray(board.arrows) ? board.arrows : []).slice(0, MAX_ITEMS);
  const currentTitle = typeof body.title === "string" ? body.title : typeof board.title === "string" ? board.title : "";
  const description = typeof body.description === "string" ? body.description : typeof board.description === "string" ? board.description : "";
  const formation = typeof body.formation_name === "string" ? body.formation_name : typeof board.formation_name === "string" ? board.formation_name : "";
  const press = isPressLevel(body.press_level) ? body.press_level : normalizePress(board.press_level);

  // 비용 폭주 방지: AI 추천·다듬기와 같은 하루 호출 횟수를 DB에서 원자적으로 증가시킨다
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

  const prompt = buildTitlePrompt({
    currentTitle,
    formation,
    view: normalizeView(board.view),
    press,
    description,
    tokens,
    arrows,
  });

  try {
    const anthropic = new Anthropic({ apiKey });
    const completion = await anthropic.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 600,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: prompt }],
    });
    const textBlock = completion.content.find((b): b is Anthropic.TextBlock => b.type === "text");
    const titles = parseTitleSuggestions(textBlock?.text);
    if (titles.length === 0) throw new Error("empty response");
    return NextResponse.json({ titles });
  } catch (e) {
    // 실패한 호출은 할당량에서 제외 (최선 노력)
    await supabaseAdmin.rpc("decrement_ai_usage", { p_team_id: teamId, p_date: today }).then(() => {}, () => {});
    console.error("Claude tactics ai-title error:", e instanceof Error ? e.message : String(e));
    return NextResponse.json({ error: "AI 제목을 만들지 못했어요. 다시 시도해주세요." }, { status: 500 });
  }
}
