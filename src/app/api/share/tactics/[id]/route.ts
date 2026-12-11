import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { publicBoardPayload } from "@/lib/tacticsBoard";

// 로그인 없이 보는 공유용 전술판. 감독·코치가 '게시'한 전술판만 내려주고(게시를 끄면 링크가 바로 막힘),
// 화면이 쓰는 컬럼만 select한다. 팀 id·작성자·선수별 역할 메모는 내보내지 않는다.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const { data, error } = await supabaseAdmin
    .from("tactics_boards")
    .select("id, title, formation_name, view, press_level, description, tokens, arrows")
    .eq("id", id)
    .eq("published", true)
    .limit(1);
  const board = error ? null : publicBoardPayload(data?.[0]);
  if (!board) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(board);
}
