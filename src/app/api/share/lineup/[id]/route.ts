import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

// 로그인 없이 보는 공유용 라인업. 화면이 쓰는 컬럼만 내려준다(select("*") 금지).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const { data, error } = await supabaseAdmin
    .from("baseball_lineups")
    .select("team_id, name, use_dh, batting_order, pitcher_member_id, bench, matches(match_date, title)")
    .eq("id", id)
    .limit(1);
  const row = data?.[0];
  if (error || !row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const batting = (row.batting_order ?? []) as { member_id: string; position: string }[];
  const bench = (row.bench ?? []) as string[];
  const ids = [...new Set([...batting.map(e => e.member_id), ...(row.pitcher_member_id ? [row.pitcher_member_id as string] : []), ...bench])];

  // 이름은 이 라인업이 속한 팀의 팀원에서만 찾는다(다른 팀 id가 섞여 있어도 이름이 나오지 않게)
  const names: Record<string, string> = {};
  if (ids.length > 0) {
    const { data: members } = await supabaseAdmin
      .from("team_members")
      .select("id, name")
      .eq("team_id", row.team_id)
      .in("id", ids);
    (members ?? []).forEach(m => { names[m.id as string] = m.name as string; });
  }

  return NextResponse.json({
    name: row.name,
    use_dh: row.use_dh,
    batting_order: batting,
    pitcher_member_id: row.pitcher_member_id,
    bench,
    matches: Array.isArray(row.matches) ? row.matches[0] ?? null : row.matches ?? null,
    names,
  });
}
