import { supabaseAdmin } from "@/lib/supabase";

// 라인업에서 고를 수 있는 선수: 이 팀의 활동 중인 팀원 전체(정규 + 용병). 나간 팀원(left_at)은 제외.
export async function getActiveTeamMemberIds(teamId: string): Promise<Set<string>> {
  const { data } = await supabaseAdmin
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .is("left_at", null);
  return new Set((data ?? []).map(r => r.id as string));
}

// 목록·단건 조회가 같이 쓰는 컬럼(필요한 것만)
export const LINEUP_COLUMNS = "id, match_id, name, use_dh, batting_order, pitcher_member_id, bench, created_at, updated_at, matches(title, match_date)";

export const DUPLICATE_NAME_ERROR = (name: string) => `"${name}" 이름이 이미 있어요. 다른 이름을 사용해주세요.`;
