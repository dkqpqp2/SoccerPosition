import { supabaseAdmin } from "./supabase";
import { pickTeamAttendingMembers, type TeamMemberRow } from "./attendingMembers";

export type TeamRole = "owner" | "manager" | "coach" | "president" | "member" | "treasurer";

export async function getUserId(kakaoId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("kakao_id", kakaoId)
    .single();
  return data?.id ?? null;
}

/**
 * 내가 소유한 팀 중 가장 먼저 만든 팀(첫 팀). 한 사람이 종목별로 여러 팀을 소유할 수 있어서
 * `.single()`로 찾으면 두 번째 팀부터 오류가 나므로 항상 이 함수를 쓴다. 소유한 팀이 없으면 null.
 */
export async function getFirstOwnedTeamId(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("teams")
    .select("id")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}

/** active_team_id 기준으로 현재 팀 반환 */
export async function getTeamId(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("users")
    .select("active_team_id")
    .eq("id", userId)
    .single();
  return data?.active_team_id ?? null;
}

export async function getUserAndTeam(
  kakaoId: string
): Promise<{ userId: string | null; teamId: string | null }> {
  const userId = await getUserId(kakaoId);
  if (!userId) return { userId: null, teamId: null };
  const teamId = await getTeamId(userId);
  return { userId, teamId };
}

export async function getUserRole(
  userId: string,
  teamId: string
): Promise<TeamRole | null> {
  const { data } = await supabaseAdmin
    .from("team_users")
    .select("role")
    .eq("user_id", userId)
    .eq("team_id", teamId)
    .single();
  return (data?.role as TeamRole) ?? null;
}

/** 등번호 최대값 (3자리) */
export const MAX_JERSEY_NUMBER = 999;

/** 등번호 값 검사: 0~999 사이의 정수만 (비우는 null은 호출하는 쪽에서 따로 허용) */
export function isValidJerseyNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_JERSEY_NUMBER;
}

/** 팀원 등번호 입력·수정 가능 여부 (팀장, 회장) */
export function canEditJersey(role: TeamRole | null): boolean {
  return role === "owner" || role === "president";
}

/** 포지션 배정 / 경기 생성·삭제 가능 여부 (관리자, 감독, 코치, 회장) */
export function canManage(role: TeamRole | null): boolean {
  return role === "owner" || role === "manager" || role === "coach" || role === "president";
}

/** 피드백 작성 가능 여부 (관리자, 감독, 코치, 회장) */
export function canFeedback(role: TeamRole | null): boolean {
  return role === "owner" || role === "manager" || role === "coach" || role === "president";
}

/** 역할 임명 / 강퇴 가능 여부 (관리자 전용) */
export function isOwner(role: TeamRole | null): boolean {
  return role === "owner";
}

/** 회비 관리 가능 여부 (관리자 or 총무) */
export function canManageDues(role: TeamRole | null): boolean {
  return role === "owner" || role === "treasurer";
}

/** 내전 생성·관리 가능 여부 (관리자, 매니저, 회장 — 코치 제외) */
export function canManageScrimmage(role: TeamRole | null): boolean {
  return role === "owner" || role === "manager" || role === "president";
}

/** 유니폼 관리 가능 여부 (팀장, 매니저, 회장 — 코치 제외) */
export function canManageUniforms(role: TeamRole | null): boolean {
  return role === "owner" || role === "manager" || role === "president";
}

const BACKUP_MEMBER_FIELDS = ["id", "user_id", "name", "position_1st", "position_2nd", "jersey_number", "is_mercenary", "is_cafe_mercenary", "referrer"] as const;
const MAX_BACKUP_SLOTS = 60;

/**
 * 포지션 배정 후보(슬롯id -> [후보1, 후보2])를 정리한다. 모양이 틀린 값은 버리고, 후보 member_id가
 * 실제 이 팀 소속인지 검증해서 아니면 빈 칸(null)으로 치환 — 다른 팀 id가 섞여 들어가는 것 방지.
 * 클라이언트가 보낸 객체 전체를 저장하지 않고 화면에 쓰는 필드만 남긴다.
 */
export async function sanitizeBackups(
  raw: unknown,
  teamId: string
): Promise<Record<string, [Record<string, unknown> | null, Record<string, unknown> | null]>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const picked: Record<string, [Record<string, unknown> | null, Record<string, unknown> | null]> = {};
  const candidateIds = new Set<string>();
  for (const [slotId, list] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_BACKUP_SLOTS)) {
    if (!Array.isArray(list)) continue;
    const pair: [Record<string, unknown> | null, Record<string, unknown> | null] = [null, null];
    for (let i = 0; i < 2; i++) {
      const m = list[i];
      if (!m || typeof m !== "object" || typeof (m as { id?: unknown }).id !== "string") continue;
      const slim: Record<string, unknown> = {};
      for (const f of BACKUP_MEMBER_FIELDS) {
        if ((m as Record<string, unknown>)[f] !== undefined) slim[f] = (m as Record<string, unknown>)[f];
      }
      pair[i] = slim;
      candidateIds.add(slim.id as string);
    }
    if (pair[0] || pair[1]) picked[slotId] = pair;
  }
  if (candidateIds.size === 0) return {};

  const { data: validMembers } = await supabaseAdmin
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .in("id", [...candidateIds]);
  const validIds = new Set((validMembers ?? []).map(m => m.id));

  const out: Record<string, [Record<string, unknown> | null, Record<string, unknown> | null]> = {};
  for (const [slotId, pair] of Object.entries(picked)) {
    const checked: [Record<string, unknown> | null, Record<string, unknown> | null] = [
      pair[0] && validIds.has(pair[0].id as string) ? pair[0] : null,
      pair[1] && validIds.has(pair[1].id as string) ? pair[1] : null,
    ];
    if (checked[0] || checked[1]) out[slotId] = checked;
  }
  return out;
}

/**
 * 포지션 배정 result(슬롯id -> {id: member_id, ...} | null)에 담긴 member_id가
 * 실제 이 팀 소속인지 검증 — 아니면 미배정(null)으로 치환해서 다른 팀 id가 섞여 들어가는 것 방지
 */
export async function sanitizeResult(
  result: Record<string, { id: string; [key: string]: unknown } | null> | null | undefined,
  teamId: string
): Promise<Record<string, { id: string; [key: string]: unknown } | null>> {
  if (!result || typeof result !== "object") return {};

  const candidateIds = Object.values(result)
    .filter((m): m is { id: string } => !!m && typeof m.id === "string")
    .map(m => m.id);

  if (candidateIds.length === 0) return result as Record<string, { id: string; [key: string]: unknown } | null>;

  const { data: validMembers } = await supabaseAdmin
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .in("id", candidateIds);
  const validIds = new Set((validMembers ?? []).map(m => m.id));

  const sanitized: Record<string, { id: string; [key: string]: unknown } | null> = {};
  for (const [slotId, member] of Object.entries(result)) {
    sanitized[slotId] = member && validIds.has(member.id) ? member : null;
  }
  return sanitized;
}

/** 참가 인원 목록을 이 팀 소속 선수만 남겨 저장 형태로 만든다 (id 기준으로 DB에서 다시 조회). */
export async function sanitizeAttendingMembersForTeam(input: unknown, teamId: string) {
  if (!Array.isArray(input)) return null;
  const ids = input
    .map(m => (m && typeof m === "object" ? (m as { id?: unknown }).id : undefined))
    .filter((id): id is string => typeof id === "string");
  if (ids.length === 0) return pickTeamAttendingMembers(input, []);
  const { data } = await supabaseAdmin
    .from("team_members")
    .select("id, name, position_1st, position_2nd, jersey_number, is_mercenary, is_cafe_mercenary, referrer")
    .eq("team_id", teamId)
    .in("id", ids);
  return pickTeamAttendingMembers(input, (data ?? []) as TeamMemberRow[]);
}
