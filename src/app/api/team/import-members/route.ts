import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserAndTeam, getUserRole, canManage, isOwner } from "@/lib/team";
import { normalizeSport } from "@/lib/sports";
import { planImport, type SourceMember } from "@/lib/importMembers";

// 다른 내 팀에서 팀원을 "한 번 복사"한다. 가져온 뒤에는 두 팀이 따로 움직인다.
// 계정(user_id)은 연결하지 않는다 = 임의 팀원. 본인 동의 없이 다른 팀에 가입시키지 않으려는 것이다.
// 등번호까지 같이 가져오므로, 등번호 입력 권한(/api/members: 팀장·회장)보다 좁게 대상 팀의 팀장만 가져올 수 있다.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IMPORT = 200;

type Check =
  | { ok: false; res: NextResponse }
  | { ok: true; teamId: string; sourceId: string; sameSport: boolean };

// 공통 점검: 로그인, 대상(현재) 팀의 팀장, 원본 팀의 관리자급, 서로 다른 팀
async function check(sourceId: unknown): Promise<Check> {
  const fail = (error: string, status: number): Check => ({ ok: false, res: NextResponse.json({ error }, { status }) });

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return fail("Unauthorized", 401);
  const { userId, teamId } = await getUserAndTeam(session.user.id);
  if (!userId || !teamId) return fail("Team not found", 404);

  if (!isOwner(await getUserRole(userId, teamId))) return fail("팀원 가져오기는 팀장만 할 수 있어요.", 403);

  if (typeof sourceId !== "string" || !UUID.test(sourceId)) return fail("가져올 팀을 골라 주세요.", 400);
  if (sourceId === teamId) return fail("같은 팀에서는 가져올 수 없어요.", 400);
  // 원본 팀에서도 팀원 목록을 볼 수 있는 관리자급이어야 한다(다른 팀 명단이 새어 나가지 않게)
  if (!canManage(await getUserRole(userId, sourceId))) return fail("그 팀의 팀원 목록을 볼 권한이 없어요.", 403);

  const { data: teams } = await supabaseAdmin.from("teams").select("id, sport").in("id", [teamId, sourceId]);
  const sportOf = (id: string) => normalizeSport(teams?.find(t => t.id === id)?.sport);
  const a = sportOf(teamId), b = sportOf(sourceId);
  return { ok: true, teamId, sourceId, sameSport: a !== null && a === b };
}

// 원본 팀의 가져올 수 있는 팀원: 현재 활동 중인 정규 팀원(용병 제외)
async function loadSource(sourceId: string): Promise<SourceMember[]> {
  const { data } = await supabaseAdmin
    .from("team_members")
    .select("id, name, jersey_number, position_1st, position_2nd")
    .eq("team_id", sourceId)
    .eq("is_mercenary", false)
    .is("left_at", null)
    .order("created_at", { ascending: true });
  return (data ?? []) as SourceMember[];
}

async function loadTarget(teamId: string) {
  const { data } = await supabaseAdmin.from("team_members").select("name, jersey_number").eq("team_id", teamId).is("left_at", null);
  return (data ?? []) as { name: string; jersey_number: number | null }[];
}

export async function GET(req: NextRequest) {
  const c = await check(new URL(req.url).searchParams.get("source_team_id"));
  if (!c.ok) return c.res;

  const [source, target] = await Promise.all([loadSource(c.sourceId), loadTarget(c.teamId)]);
  const taken = new Set(target.map(t => t.name.trim().toLowerCase()));
  return NextResponse.json({
    same_sport: c.sameSport,
    members: source.map(m => ({ ...m, already_in_team: taken.has(m.name.trim().toLowerCase()) })),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const c = await check(body?.source_team_id);
  if (!c.ok) return c.res;

  const ids: unknown = body?.member_ids;
  if (!Array.isArray(ids) || ids.length === 0) return NextResponse.json({ error: "가져올 팀원을 골라 주세요." }, { status: 400 });
  if (ids.length > MAX_IMPORT) return NextResponse.json({ error: `한 번에 ${MAX_IMPORT}명까지 가져올 수 있어요.` }, { status: 400 });

  // 요청에 들어온 member_id가 모두 "원본 팀의 가져올 수 있는 팀원"인지 따로 검증(다른 팀 id 방지)
  const source = await loadSource(c.sourceId);
  const byId = new Map(source.map(m => [m.id, m]));
  const selected: SourceMember[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id !== "string" || !byId.has(id)) return NextResponse.json({ error: "가져올 수 없는 팀원이 들어 있어요." }, { status: 400 });
    if (seen.has(id)) continue;
    seen.add(id);
    selected.push(byId.get(id)!);
  }

  const plan = planImport(selected, await loadTarget(c.teamId), c.sameSport);

  if (plan.toInsert.length > 0) {
    const { error } = await supabaseAdmin.from("team_members").insert(
      plan.toInsert.map(r => ({
        team_id: c.teamId,
        user_id: null, // 임의 팀원(계정 미연결)
        name: r.name,
        jersey_number: r.jersey_number,
        position_1st: r.position_1st,
        position_2nd: r.position_2nd,
        is_mercenary: false,
        is_cafe_mercenary: false,
      })),
    );
    if (error) {
      console.error("import members error:", error.message);
      return NextResponse.json({ error: "팀원을 가져오지 못했어요. 다시 시도해주세요." }, { status: 500 });
    }
  }

  return NextResponse.json({ added: plan.toInsert.length, skipped: plan.skipped, jersey_cleared: plan.jerseyCleared });
}
