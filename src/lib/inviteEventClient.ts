import type { ClientInviteEvent } from "@/lib/inviteEvents";

/** 초대 퍼널 기록 (통계용). 기다리지 않고, 실패해도 화면 동작에는 영향이 없다. */
export function reportInviteEvent(kind: ClientInviteEvent, inviteCode?: string): void {
  try {
    void fetch("/api/team/invite-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, invite_code: inviteCode }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // 기록 실패는 무시
  }
}
