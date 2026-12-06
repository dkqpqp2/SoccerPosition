import { supabaseAdmin } from "./supabase";
import { effectiveSport, GEAR_TEXT, type Sport } from "./sports";

export interface UniformCategory {
  id: string;
  name: string;
  sort_order: number;
}

async function listCategories(teamId: string) {
  return supabaseAdmin
    .from("uniform_categories")
    .select("id, name, sort_order")
    .eq("team_id", teamId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
}

/** 팀의 종목. 비어 있거나 알 수 없으면 축구 */
export async function getTeamSport(teamId: string): Promise<Sport> {
  const { data } = await supabaseAdmin.from("teams").select("sport").eq("id", teamId).limit(1);
  return effectiveSport(data?.[0]?.sport);
}

/** 팀의 유니폼·장비 항목 목록. 하나도 없으면 종목별 기본 항목을 만든다(축구: 하계·동계, 야구: 상의·바지·모자·글러브·배트). 동시에 불러도 (team_id, name) 유니크라 중복되지 않는다. */
export async function getUniformCategories(teamId: string): Promise<{ data: UniformCategory[]; error: string | null; sport: Sport }> {
  const sport = await getTeamSport(teamId);
  const first = await listCategories(teamId);
  if (first.error) return { data: [], error: first.error.message, sport };
  if (first.data?.length) return { data: first.data, error: null, sport };

  await supabaseAdmin
    .from("uniform_categories")
    .upsert(
      GEAR_TEXT[sport].defaults.map((name, i) => ({ team_id: teamId, name, sort_order: i })),
      { onConflict: "team_id,name", ignoreDuplicates: true }
    );
  const again = await listCategories(teamId);
  if (again.error) return { data: [], error: again.error.message, sport };
  return { data: again.data ?? [], error: null, sport };
}
