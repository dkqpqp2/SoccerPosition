import { supabaseAdmin } from "@/lib/supabase";
import type { InviteEventKind } from "@/lib/inviteEvents";

/**
 * 초대 퍼널 이벤트 한 건을 기록한다. 통계용이라서 실패해도 절대 던지지 않는다
 * (기록 때문에 팀 합류·링크 공유가 막히면 안 된다).
 */
export async function recordInviteEvent(teamId: string, userId: string | null, kind: InviteEventKind): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from("invite_events").insert({ team_id: teamId, user_id: userId, kind });
    if (error) console.error("[invite_events] insert failed:", error.message);
  } catch (e) {
    console.error("[invite_events] insert threw:", e);
  }
}
