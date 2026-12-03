import { BASEBALL_POSITION_MAP } from "./positions";

// 야구 라인업 입력 검증 (API 라우트가 쓰고, 단독으로 검증할 수 있게 분리한 순수 함수)

export type LineupEntry = { member_id: string; position: string };

export type LineupValue = {
  name: string;
  use_dh: boolean;
  batting_order: LineupEntry[]; // 순서가 곧 타순(1번부터), 최대 9칸
  pitcher_member_id: string | null; // 지명타자를 쓸 때만 값이 있다(투수는 타순 밖)
  bench: string[]; // 후보 선수 member_id
};

export type LineupResult = { ok: true; value: LineupValue } | { ok: false; error: string };

const MAX_NAME = 60;
const MAX_BATTERS = 9;
const MAX_BENCH = 30;

const fail = (error: string): LineupResult => ({ ok: false, error });

/**
 * 요청 바디를 검증하고 저장할 모양으로 정리한다.
 * @param teamMemberIds 이 팀의 활동 중인 팀원 id 전체 — 여기에 없는 id가 섞여 있으면 거절(다른 팀 id 방지)
 */
export function validateLineup(input: unknown, teamMemberIds: Set<string>): LineupResult {
  if (!input || typeof input !== "object") return fail("라인업 정보가 올바르지 않아요.");
  const o = input as Record<string, unknown>;

  const name = typeof o.name === "string" ? o.name.trim() : "";
  if (!name) return fail("라인업 이름을 적어 주세요.");
  if (name.length > MAX_NAME) return fail(`라인업 이름은 ${MAX_NAME}자까지 쓸 수 있어요.`);

  if (typeof o.use_dh !== "boolean") return fail("지명타자 사용 여부가 올바르지 않아요.");
  const useDh = o.use_dh;

  if (!Array.isArray(o.batting_order) || o.batting_order.length === 0) return fail("타순에 선수를 한 명 이상 넣어 주세요.");
  if (o.batting_order.length > MAX_BATTERS) return fail(`타순은 ${MAX_BATTERS}명까지예요.`);

  const used = new Set<string>(); // 타순·투수·후보를 통틀어 한 선수는 한 번만
  const positions = new Set<string>();
  const battingOrder: LineupEntry[] = [];
  for (const raw of o.batting_order) {
    if (!raw || typeof raw !== "object") return fail("타순 정보가 올바르지 않아요.");
    const { member_id, position } = raw as Record<string, unknown>;
    if (typeof member_id !== "string" || typeof position !== "string") return fail("타순 정보가 올바르지 않아요.");
    if (!Object.prototype.hasOwnProperty.call(BASEBALL_POSITION_MAP, position)) return fail(`"${position}"은(는) 야구 포지션이 아니에요.`);
    if (!teamMemberIds.has(member_id)) return fail("이 팀의 팀원이 아닌 선수가 들어 있어요.");
    if (used.has(member_id)) return fail("같은 선수를 두 번 넣을 수 없어요.");
    if (positions.has(position)) return fail(`${BASEBALL_POSITION_MAP[position].description} 자리가 겹쳐요.`);
    if (position === "DH" && !useDh) return fail("지명타자를 쓰지 않는 라인업에는 지명타자 자리가 없어요.");
    if (position === "P" && useDh) return fail("지명타자를 쓰면 투수는 타순 밖에 따로 정해요.");
    used.add(member_id);
    positions.add(position);
    battingOrder.push({ member_id, position });
  }

  let pitcher: string | null = null;
  if (useDh) {
    if (typeof o.pitcher_member_id !== "string" || !o.pitcher_member_id) return fail("지명타자를 쓰면 투수를 따로 정해 주세요.");
    if (!teamMemberIds.has(o.pitcher_member_id)) return fail("이 팀의 팀원이 아닌 선수가 들어 있어요.");
    if (used.has(o.pitcher_member_id)) return fail("투수가 타순에도 들어 있어요.");
    pitcher = o.pitcher_member_id;
    used.add(pitcher);
  }

  if (!Array.isArray(o.bench)) return fail("후보 정보가 올바르지 않아요.");
  if (o.bench.length > MAX_BENCH) return fail(`후보는 ${MAX_BENCH}명까지예요.`);
  const bench: string[] = [];
  for (const id of o.bench) {
    if (typeof id !== "string" || !teamMemberIds.has(id)) return fail("이 팀의 팀원이 아닌 선수가 들어 있어요.");
    if (used.has(id)) return fail("같은 선수를 두 번 넣을 수 없어요.");
    used.add(id);
    bench.push(id);
  }

  return { ok: true, value: { name, use_dh: useDh, batting_order: battingOrder, pitcher_member_id: pitcher, bench } };
}
