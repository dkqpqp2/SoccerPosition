// 초대 퍼널 기록: 팀장이 링크를 보냈는지(share) → 받은 사람이 열었는지(open) → 합류했는지(join) / 막혔는지(blocked).
// DB 테이블 invite_events.kind의 check 제약과 같은 값이어야 한다.
export const INVITE_EVENT_KINDS = ["share", "open", "join", "blocked"] as const;
export type InviteEventKind = (typeof INVITE_EVENT_KINDS)[number];

// 브라우저가 직접 보낼 수 있는 종류. join/blocked는 서버가 결과를 보고 기록하므로 클라이언트가 보내면 거부한다.
const CLIENT_KINDS = ["share", "open"] as const;
export type ClientInviteEvent = (typeof CLIENT_KINDS)[number];

export function parseClientInviteEvent(value: unknown): ClientInviteEvent | null {
  return CLIENT_KINDS.find(k => k === value) ?? null;
}
