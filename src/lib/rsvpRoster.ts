// 홈 "다가오는 경기" 카드에서 참석/불참/미정을 눌렀을 때 보여줄 이름 명단.
// 응답하지 않은 정규 팀원도 "미정"에 넣는다 (용병은 제외).

export type RsvpRosterStatus = "attending" | "absent" | "maybe";
export type RsvpRoster = Record<RsvpRosterStatus, string[]>;

export interface RosterPerson {
  // 사람 한 명을 가리키는 키: 계정이 있으면 user_id, 없으면 `m:<team_members.id>`
  key: string;
  name: string;
  status: string;
}

export interface RosterMember {
  id: string;
  name: string;
  user_id: string | null;
  is_mercenary: boolean;
}

const byKorean = (a: string, b: string) => a.localeCompare(b, "ko");

export function buildRsvpRoster(people: RosterPerson[], members: RosterMember[]): RsvpRoster {
  const nameByKey = new Map<string, string>();
  members.forEach(m => nameByKey.set(m.user_id ?? `m:${m.id}`, m.name));

  const roster: RsvpRoster = { attending: [], absent: [], maybe: [] };
  const answered = new Set<string>();
  people.forEach(p => {
    answered.add(p.key);
    // 팀에 등록된 이름을 우선 쓴다 (카톡 닉네임과 다를 수 있어서)
    const name = nameByKey.get(p.key) ?? p.name;
    if (p.status === "attending" || p.status === "absent" || p.status === "maybe") {
      roster[p.status].push(name);
    }
  });

  members.forEach(m => {
    if (m.is_mercenary) return;
    if (!answered.has(m.user_id ?? `m:${m.id}`)) roster.maybe.push(m.name);
  });

  roster.attending.sort(byKorean);
  roster.absent.sort(byKorean);
  roster.maybe.sort(byKorean);
  return roster;
}
