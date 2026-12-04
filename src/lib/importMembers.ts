// 다른 팀에서 팀원 한 번 복사하기 — 무엇을 넣고 무엇을 건너뛸지 정하는 순수 함수(API 라우트가 쓴다)

export type SourceMember = {
  id: string;
  name: string;
  jersey_number: number | null;
  position_1st: string | null;
  position_2nd: string | null;
};

export type TargetMember = { name: string; jersey_number: number | null };

export type ImportRow = {
  name: string;
  jersey_number: number | null;
  position_1st: string | null;
  position_2nd: string | null;
};

export type ImportPlan = {
  toInsert: ImportRow[];
  skipped: { name: string; reason: string }[];
  jerseyCleared: { name: string; jersey_number: number }[]; // 등번호가 겹쳐서 비워 둔 사람
};

const norm = (s: string) => s.trim().toLowerCase();

/**
 * @param selected 가져오려고 고른 원본 팀원 (순서 유지)
 * @param target 대상 팀의 현재 활동 팀원 (이름·등번호 중복 판정용)
 * @param sameSport 두 팀 종목이 같을 때만 포지션을 가져온다(SS 같은 코드는 종목마다 뜻이 다름)
 */
export function planImport(selected: SourceMember[], target: TargetMember[], sameSport: boolean): ImportPlan {
  const names = new Set(target.map(t => norm(t.name)));
  const jerseys = new Set(target.map(t => t.jersey_number).filter((n): n is number => n != null));
  const plan: ImportPlan = { toInsert: [], skipped: [], jerseyCleared: [] };

  for (const m of selected) {
    const name = m.name.trim();
    if (!name) { plan.skipped.push({ name: m.name, reason: "이름이 비어 있어요" }); continue; }
    if (names.has(norm(name))) { plan.skipped.push({ name, reason: "같은 이름의 팀원이 이미 있어요" }); continue; }

    let jersey = m.jersey_number;
    if (jersey != null && jerseys.has(jersey)) {
      plan.jerseyCleared.push({ name, jersey_number: jersey });
      jersey = null;
    }

    names.add(norm(name));
    if (jersey != null) jerseys.add(jersey);
    plan.toInsert.push({
      name,
      jersey_number: jersey,
      position_1st: sameSport ? m.position_1st : null,
      position_2nd: sameSport ? m.position_2nd : null,
    });
  }
  return plan;
}
