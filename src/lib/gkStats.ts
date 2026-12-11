import { supabaseAdmin } from "@/lib/supabase";
import { goalkeeperIds } from "@/lib/assignStats";

/**
 * 골키퍼 쿼터 수 자동 집계: 경기(matchIds)에 연결된 저장 배정(쿼터)에서 골키퍼 자리에 선 횟수를 팀원 id별로 센다.
 * 골·어시·참석은 경기 단위지만 골키퍼는 쿼터 단위. 수동 입력분(player_stats.gk_quarters)은 호출하는 쪽에서 더한다.
 */
export async function autoGoalkeeperQuarters(teamId: string, matchIds: string[]): Promise<Record<string, number>> {
  const map: Record<string, number> = {};
  if (matchIds.length === 0) return map;
  const { data } = await supabaseAdmin
    .from("position_assignments")
    .select("result, formation_slots")
    .eq("team_id", teamId)
    .in("match_id", matchIds);
  (data ?? []).forEach(q => {
    goalkeeperIds({ result: q.result ?? {}, formation_slots: q.formation_slots }).forEach(id => {
      map[id] = (map[id] ?? 0) + 1;
    });
  });
  return map;
}
