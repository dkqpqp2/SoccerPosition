// 팀 역할별 최대 인원 (서버 검증과 화면 표시가 같은 값을 쓴다 — 서버 전용 코드를 import하지 않는 순수 모듈)
// 팀장(owner)은 팀을 만든 한 명뿐이라 여기서 다루지 않고, 일반 팀원(member)은 제한이 없다.

export const ROLE_LIMITS = {
  president: 1, // 회장
  manager: 1, // 감독
  coach: 3, // 코치
  treasurer: 1, // 총무
} as const;

export type LimitedRole = keyof typeof ROLE_LIMITS;

const ROLE_NAMES: Record<LimitedRole, string> = {
  president: "회장",
  manager: "감독",
  coach: "코치",
  treasurer: "총무",
};

export function isLimitedRole(role: string): role is LimitedRole {
  return Object.prototype.hasOwnProperty.call(ROLE_LIMITS, role);
}

/** 이 역할의 정원이 이미 찼는지. `currentCount`는 바꾸려는 사람을 뺀 현재 인원 */
export function isRoleFull(role: string, currentCount: number): boolean {
  return isLimitedRole(role) && currentCount >= ROLE_LIMITS[role];
}

/** 정원이 찼을 때 보여줄 안내 문구 */
export function roleFullMessage(role: LimitedRole): string {
  const name = ROLE_NAMES[role];
  return `${name} 자리가 이미 찼어요 (팀당 최대 ${ROLE_LIMITS[role]}명). 기존 ${name}의 역할을 먼저 바꿔 주세요.`;
}
