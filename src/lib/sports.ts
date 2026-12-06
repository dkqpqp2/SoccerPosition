// 팀 종목: 'soccer'(축구·풋살) | 'baseball'. DB의 teams.sport가 null이면 "아직 안 고름"(새 팀의 팀장에게 선택 화면을 보여준다).
// 종목이 비어 있거나 알 수 없는 값이어도 화면은 축구와 똑같이 동작해야 한다 → effectiveSport.

export type Sport = "soccer" | "baseball";

const SPORTS: readonly Sport[] = ["soccer", "baseball"];

/** DB 값을 종목으로 바꾼다. 알 수 없는 값·null은 null(= 아직 안 고름) */
export function normalizeSport(v: unknown): Sport | null {
  return typeof v === "string" && (SPORTS as readonly string[]).includes(v) ? (v as Sport) : null;
}

/** 화면 동작을 정할 때 쓰는 종목 — 비어 있거나 알 수 없으면 축구 */
export function effectiveSport(v: unknown): Sport {
  return normalizeSport(v) ?? "soccer";
}

/** 종목 선택 화면의 선택지. 농구는 준비 중이라 고를 수 없다 */
export const SPORT_OPTIONS: { value: Sport | "basketball"; label: string; description: string; available: boolean }[] = [
  { value: "soccer", label: "축구 · 풋살", description: "포메이션, 포지션 배정, 전술판, 내전", available: true },
  { value: "baseball", label: "야구", description: "타순과 수비 포지션 라인업", available: true },
  { value: "basketball", label: "농구", description: "준비 중이에요", available: false },
];

/** 유니폼·장비 관리 화면의 종목별 이름과 예시. 축구는 하계·동계 유니폼, 야구는 상의·바지·글러브·배트 같은 장비 */
export const GEAR_TEXT: Record<Sport, {
  menu: string; // 메뉴·화면 제목
  mine: string; // 마이페이지 카드 제목
  defaults: string[]; // 처음 만들어 주는 항목
  addPlaceholder: string;
  helpCheck: string;
  helpAdd: string;
  forbidden: string;
}> = {
  soccer: {
    menu: "유니폼 관리",
    mine: "내 유니폼",
    defaults: ["하계", "동계"],
    addPlaceholder: "항목 추가 (예: 조끼, 신가드)",
    helpCheck: "팀원별로 하계·동계 같은 항목을 가지고 있으면 체크해요. 칸을 누르면 바로 저장돼요.",
    helpAdd: "조끼, 신가드처럼 필요한 항목을 이름만 적어 추가할 수 있어요. 연필로 이름을 바꾸고, 휴지통으로 지워요.",
    forbidden: "유니폼 관리는 팀장·매니저·회장만 볼 수 있어요.",
  },
  baseball: {
    menu: "장비 관리",
    mine: "내 장비",
    defaults: ["상의", "바지", "모자", "글러브", "배트"],
    addPlaceholder: "항목 추가 (예: 헬멧, 스파이크)",
    helpCheck: "팀원별로 상의·바지·글러브 같은 장비를 가지고 있으면 체크해요. 칸을 누르면 바로 저장돼요.",
    helpAdd: "헬멧, 포수 장비, 스파이크처럼 필요한 항목을 이름만 적어 추가할 수 있어요. 연필로 이름을 바꾸고, 휴지통으로 지워요.",
    forbidden: "장비 관리는 팀장·매니저·회장만 볼 수 있어요.",
  },
};

/** 야구 팀에서 숨기는 메뉴 경로 — 축구·풋살 전용 기능 */
export const SOCCER_ONLY_PATHS: string[] = [
  "/formations",
  "/assign",
  "/tactics",
  "/tactics/shared",
  "/scrimmage",
  "/stats",
  "/feedback",
];
