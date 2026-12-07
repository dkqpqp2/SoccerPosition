// 전술판 템플릿 — 코너킥·역습·압박·빌드업 같은 상황별 전술을 말·화살표 데이터로 미리 만들어 둔 것.
// 감독·코치가 골라서 시작한 뒤 우리 팀에 맞게 고친다. 만들어진 보드는 일반 전술판과 똑같이 편집·재생·게시된다.
// 순수 데이터와 함수만 둔다(React·DB 의존 없음).
//
// 좌표(0~100)는 전술판과 같다. 반코트(view: "half")는 위쪽이 골라인(y=4)이고 골대는 x 44.6~55.4,
// 코너킥은 오른쪽 위 코너(공 x≈95, y≈7)에서 차고 "좌우 반전"으로 왼쪽 코너로 바꿀 수 있다.
// 전체 코트(view: "full")는 우리 팀이 아래에서 위로 공격한다.
//
// 재생 규칙(tacticsPlayback.ts) 때문에 지켜야 하는 것:
//  - 움직임 화살표는 시작점이 그 선수의 자리와 같아야 그 선수가 따라간다.
//  - 패스는 도착 지점 근처(14 이내)에서 끝나는 움직임과 같은 단계로 묶인다. 단계는 패스 순서대로.
//  - 다음 패스는 앞 패스가 끝난 곳에서 시작해야 공이 끊기지 않는다.

import type { Arrow, BoardView, Token } from "@/lib/tacticsBoard";

export type TemplateCategory = "corner-attack" | "corner-defense" | "counter" | "press" | "buildup";

export interface TacticsTemplate {
  id: string;
  category: TemplateCategory;
  title: string;
  summary: string;
  /** 감독 스타일 표기가 필요한 템플릿의 안내 문구 */
  styleNote?: string;
  view: BoardView;
  tokens: Token[];
  arrows: Arrow[];
}

export const TEMPLATE_CATEGORIES: { key: TemplateCategory; label: string }[] = [
  { key: "corner-attack", label: "코너킥 공격" },
  { key: "corner-defense", label: "코너킥 수비" },
  { key: "counter", label: "역습" },
  { key: "press", label: "압박" },
  { key: "buildup", label: "빌드업" },
];

export const STYLE_DISCLAIMER = "특징을 단순화한 예시이며 실제 경기와 다를 수 있어요";

// ── 만들기 도우미 ──

const us = (id: string, pos: string, x: number, y: number, note: string, label = pos): Token =>
  ({ id, x, y, team: "us", label, pos, posManual: true, note });
const opp = (id: string, x: number, y: number, label?: string): Token =>
  ({ id, x, y, team: "opp", ...(label ? { label } : {}) });
const ball = (x: number, y: number): Token => ({ id: "ball", x, y, team: "ball" });
const move = (id: string, x1: number, y1: number, x2: number, y2: number, caption?: string, mode: Arrow["mode"] = "straight"): Arrow =>
  ({ id, x1, y1, x2, y2, mode, type: "move", ...(caption ? { caption } : {}) });
const pass = (id: string, x1: number, y1: number, x2: number, y2: number, caption: string, mode: Arrow["mode"] = "straight"): Arrow =>
  ({ id, x1, y1, x2, y2, mode, type: "pass", caption });

// 코너킥 공통: 코너 위치의 공. (말 목록은 상대 → 우리 → 공 순서로 써서, 겹칠 때 우리 선수가 위에 보이게 한다)
const CORNER_BALL = ball(95.5, 6.6);

// ── 코너킥 공격 ──

const cornerNear: TacticsTemplate = {
  id: "corner-near",
  category: "corner-attack",
  title: "니어포스트 침투",
  summary: "가까운 골대 앞으로 몰려가 수비를 끌어내고, 머리로 방향만 바꿔 뒤쪽 선수가 마무리해요.",
  view: "half",
  tokens: [
    opp("og", 50, 10, "GK"),
    opp("o1", 57, 7.8), opp("o2", 43, 7.8),
    opp("o3", 58, 19), opp("o4", 50, 20.5), opp("o5", 42, 19),
    opp("o6", 62, 31), opp("o7", 55, 38.5), opp("o8", 46, 32.5), opp("o9", 36, 32.5), opp("o10", 68, 38.5),
    us("k", "CM", 92.5, 10.6, "코너에서 가까운 골대 앞쪽으로 낮고 빠르게 크로스해요.", "키커"),
    us("st1", "ST", 64, 34, "가까운 골대 앞으로 뛰어 들어가 머리로 공을 뒤로 흘려줘요."),
    us("cb1", "CB", 48, 37, "흘러온 공을 골문 앞에서 머리로 마무리해요."),
    us("cb2", "CB", 38, 37, "먼 골대 쪽으로 돌아 들어가 두 번째 공을 노려요."),
    us("st2", "ST", 54, 43, "6야드 라인 앞으로 뛰어 들어가 리바운드를 노려요."),
    us("lw", "LW", 71, 40, "가까운 골대 쪽으로 가짜로 달려 수비를 끌어내요."),
    us("rw", "RW", 74, 61, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("cm", "CM", 45, 64, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("cdm", "CDM", 40, 94, "상대 역습에 대비해 중앙 뒤에 남아요."),
    us("lb", "LB", 66, 94, "상대 역습에 대비해 한쪽 뒤에 남아요."),
    CORNER_BALL,
  ],
  arrows: [
    pass("pa", 95.5, 6.6, 58.5, 15.2, "① 가까운 골대 앞으로 낮고 빠른 크로스"),
    move("m-st1", 64, 34, 58.5, 15.2),
    move("m-lw", 71, 40, 63, 22),
    move("mo-o3", 58, 19, 61, 17.5),
    move("mo-o6", 62, 31, 62.5, 21),
    pass("pb", 58.5, 15.2, 46, 16.8, "② 머리로 뒤로 흘려줘요"),
    move("m-cb1", 48, 37, 46, 16.8),
    move("m-cb2", 38, 37, 41, 16),
    move("m-st2", 54, 43, 51, 20.5),
    move("mo-o4", 50, 20.5, 48, 19),
    move("mo-o8", 46, 32.5, 46.5, 23),
    move("mo-og", 50, 10, 49, 12.5),
    pass("pc", 46, 16.8, 50, 4.8, "③ 문전에서 헤더 슈팅"),
  ],
};

const cornerShort: TacticsTemplate = {
  id: "corner-short",
  category: "corner-attack",
  title: "짧은 코너",
  summary: "가까운 동료에게 짧게 주고 다시 받아 각도를 바꿔 크로스해요. 수비가 코너 쪽으로 쏠리면 박스 안이 비어요.",
  view: "half",
  tokens: [
    opp("og", 50, 10, "GK"),
    opp("o1", 57, 7.8), opp("o2", 43, 7.8),
    opp("o3", 58, 19), opp("o4", 50, 20.5), opp("o5", 42, 19),
    opp("o6", 62, 31), opp("o7", 54, 38.5), opp("o8", 46, 32.5), opp("o9", 36, 32.5), opp("o10", 85, 16),
    us("k", "CM", 92.5, 10.6, "짧게 준 뒤 안쪽으로 달려 들어가 공을 되받고 크로스해요.", "키커"),
    us("sc", "CM", 88, 25, "코너 쪽으로 다가가 공을 받고, 달려오는 키커에게 돌려줘요.", "짧게"),
    us("st1", "ST", 60, 34, "크로스가 올라오면 가까운 골대 앞으로 뛰어 들어가요."),
    us("st2", "ST", 54, 43, "6야드 라인 앞에서 흘러온 공을 노려요."),
    us("cb1", "CB", 49, 37, "골문 앞으로 뛰어 들어가 머리로 마무리해요."),
    us("cb2", "CB", 38, 37, "먼 골대 쪽으로 돌아 들어가요."),
    us("lw", "LW", 68, 43, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("cm", "CM", 45, 64, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("cdm", "CDM", 40, 94, "상대 역습에 대비해 중앙 뒤에 남아요."),
    us("lb", "LB", 66, 94, "상대 역습에 대비해 한쪽 뒤에 남아요."),
    CORNER_BALL,
  ],
  arrows: [
    pass("pa", 95.5, 6.6, 90, 16, "① 가까운 동료에게 짧게 패스"),
    move("m-sc", 88, 25, 90, 16),
    move("mo-o10a", 85, 16, 88, 19),
    pass("pb", 90, 16, 78, 16, "② 안쪽으로 달려오는 키커에게 돌려줘요"),
    move("m-k", 92.5, 10.6, 78, 16),
    move("mo-o10b", 88, 19, 83, 18),
    pass("pc", 78, 16, 47, 14.5, "③ 박스 안으로 크로스"),
    move("m-cb1", 49, 37, 47, 14.5),
    move("m-cb2", 38, 37, 42, 13),
    move("m-st1", 60, 34, 55, 22),
    move("m-st2", 54, 43, 50, 20.5),
    move("mo-o4", 50, 20.5, 49, 17),
    move("mo-o8", 46, 32.5, 46, 23),
    move("mo-o3", 58, 19, 55, 17),
    move("mo-og", 50, 10, 49.5, 11.5),
    pass("pd", 47, 14.5, 50, 4.8, "④ 문전에서 마무리"),
  ],
};

const cornerFar: TacticsTemplate = {
  id: "corner-far",
  category: "corner-attack",
  title: "파포스트",
  summary: "먼 골대로 돌아 달려 들어가 머리로 박스 가운데에 떨구고, 6야드 라인 앞 선수가 마무리해요.",
  view: "half",
  tokens: [
    opp("og", 50, 10, "GK"),
    opp("o1", 57, 7.8), opp("o2", 43, 7.8),
    opp("o3", 58, 19), opp("o4", 50, 22), opp("o5", 42, 19),
    opp("o6", 63, 31), opp("o7", 55, 38.5), opp("o8", 46, 34), opp("o9", 36, 34), opp("o10", 70, 46),
    us("k", "CM", 92.5, 10.6, "먼 골대 쪽으로 높고 길게 크로스해요.", "키커"),
    us("cb1", "CB", 47, 40, "먼 골대로 돌아 달려 들어가 머리로 박스 가운데에 떨궈요."),
    us("cb2", "CB", 36, 37, "먼 골대 쪽에서 두 번째 공을 노려요."),
    us("st1", "ST", 62, 34, "가까운 골대 쪽으로 가짜로 달려 수비를 끌어내요."),
    us("st2", "ST", 53, 43, "6야드 라인 앞으로 뛰어 들어가 떨어진 공을 마무리해요."),
    us("lw", "LW", 70, 40, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("rw", "RW", 74, 61, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("cm", "CM", 46, 64, "박스 가장자리에서 튕겨 나오는 공을 기다려요."),
    us("cdm", "CDM", 40, 94, "상대 역습에 대비해 중앙 뒤에 남아요."),
    us("lb", "LB", 66, 94, "상대 역습에 대비해 한쪽 뒤에 남아요."),
    CORNER_BALL,
  ],
  arrows: [
    pass("pa", 95.5, 6.6, 40, 13, "① 먼 골대 쪽으로 높고 길게 크로스"),
    move("m-cb1", 47, 40, 40, 13, undefined, "curve"),
    move("m-cb2", 36, 37, 42, 17.5),
    move("m-st1", 62, 34, 58, 16),
    move("mo-o5", 42, 19, 41, 16),
    move("mo-o9", 36, 34, 38, 21),
    pass("pb", 40, 13, 50, 19, "② 머리로 박스 가운데에 떨궈요"),
    move("m-st2", 53, 43, 50, 19),
    move("mo-o8", 46, 34, 44, 23),
    move("mo-o4", 50, 22, 52, 21),
    move("mo-o3", 58, 19, 55, 17),
    pass("pc", 50, 19, 50, 4.8, "③ 6야드 라인 앞에서 마무리"),
  ],
};

// ── 코너킥 수비 ──

const cornerDefZonal: TacticsTemplate = {
  id: "cornerdef-zonal",
  category: "corner-defense",
  title: "지역방어",
  summary: "사람이 아니라 구역을 지켜요. 크로스가 오면 각자 자기 구역 안에서 공을 먼저 걷어내요.",
  view: "half",
  tokens: [
    opp("k", 92.5, 10.6),
    opp("a1", 60, 22), opp("a2", 52, 16), opp("a3", 44, 22), opp("a4", 57, 32.5), opp("a5", 47, 38.5), opp("a6", 36, 31), opp("a7", 64, 46), opp("a8", 46, 58),
    us("gk", "GK", 50, 10, "골문 앞 공중볼을 잡거나 쳐내요. 소리쳐서 수비수에게 알려 줘요."),
    us("rb", "RB", 57, 7.8, "가까운 골대 옆에서 골문으로 오는 공을 막아요."),
    us("lb", "LB", 43, 7.8, "먼 골대 옆에서 골문으로 오는 공을 막아요."),
    us("cb1", "CB", 58, 19, "가까운 6야드 구역을 지키고 공이 오면 걷어내요."),
    us("cb2", "CB", 50, 19, "골문 앞 한가운데 구역에서 가장 먼저 공을 걷어내요."),
    us("cb3", "CB", 42, 19, "먼 쪽 6야드 구역을 지키고 공이 오면 걷어내요."),
    us("cdm", "CDM", 50, 34, "박스 가운데 뒤 구역에서 흘러나온 공을 걷어내요."),
    us("cm1", "CM", 62, 37, "가까운 쪽 박스 가장자리에서 흘러나온 공을 막아요."),
    us("cm2", "CM", 38, 37, "먼 쪽 박스 가장자리에서 흘러나온 공을 막아요."),
    us("st1", "ST", 50, 88, "공을 걷어내면 앞으로 달려 나가 역습을 이어요."),
    CORNER_BALL,
  ],
  arrows: [
    pass("pa", 95.5, 6.6, 52, 14.5, "① 상대가 박스 한가운데로 크로스"),
    move("m-cb2", 50, 19, 52, 14.5),
    move("m-cb1", 58, 19, 56, 16),
    move("mo-a2", 52, 16, 54, 13),
    move("mo-a1", 60, 22, 57, 18),
    move("mo-a3", 44, 22, 47, 17),
    pass("pb", 52, 14.5, 50, 61, "② 수비가 박스 밖으로 걷어내요"),
    move("m-cdm", 50, 34, 50, 52),
    move("mo-a8", 46, 58, 53, 64),
    move("mo-a5", 47, 38.5, 48, 52),
    move("m-st1", 50, 88, 50, 61),
    pass("pc", 50, 61, 60, 88, "③ 걷어낸 공을 앞으로 이어 역습"),
    move("m-st1b", 50, 61, 60, 88),
  ],
};

const cornerDefHybrid: TacticsTemplate = {
  id: "cornerdef-hybrid",
  category: "corner-defense",
  title: "맨마킹+지역 혼합",
  summary: "가까운 골대 쪽 3명은 구역을 지키고, 나머지는 상대 한 명씩 맡아 붙어요. 요즘 가장 흔한 방식이에요.",
  view: "half",
  tokens: [
    opp("k", 92.5, 10.6),
    opp("a1", 65, 31), opp("a2", 55, 37), opp("a3", 47, 32.5), opp("a4", 38, 35.5), opp("a5", 60, 20.5), opp("a6", 70, 44.5), opp("a7", 50, 52), opp("a8", 44, 22),
    us("gk", "GK", 50, 10, "골문 앞 공중볼을 잡거나 쳐내요. 소리쳐서 수비수에게 알려 줘요."),
    us("rb", "RB", 57, 7.8, "구역 수비: 가까운 골대 옆을 지켜요."),
    us("cb1", "CB", 58, 19, "구역 수비: 가까운 6야드 구역에서 가장 먼저 공을 걷어내요."),
    us("lb", "LB", 43, 7.8, "구역 수비: 먼 골대 옆을 지켜요."),
    us("m1", "CB", 63, 31, "맨마킹: 맡은 상대에게 붙어 공보다 사람을 먼저 막아요.", "CB"),
    us("m2", "CM", 54, 38.5, "맨마킹: 맡은 상대에게 붙어 몸싸움에서 지지 않아요."),
    us("m3", "CB", 46, 31, "맨마킹: 맡은 상대가 움직이는 대로 따라가요.", "CB"),
    us("m4", "CM", 37, 34, "맨마킹: 맡은 상대에게 붙어 헤더를 못 하게 막아요."),
    us("m5", "CM", 68, 43, "맨마킹: 박스 가장자리의 상대를 맡아요."),
    us("cdm", "CDM", 50, 55, "박스 밖에서 흘러나온 공을 걷어내요."),
    us("st1", "ST", 50, 91, "공을 걷어내면 앞으로 달려 나가 역습을 이어요."),
    CORNER_BALL,
  ],
  arrows: [
    pass("pa", 95.5, 6.6, 51, 16, "① 상대가 박스 안으로 크로스"),
    move("m-m3", 46, 31, 51, 16),
    move("mo-a3", 47, 32.5, 54, 14.5),
    move("mo-a8", 44, 22, 48, 18),
    move("mo-a5", 60, 20.5, 56, 17.5),
    move("mo-a2", 55, 37, 53, 24),
    move("m-cb1", 58, 19, 56, 16),
    pass("pb", 51, 16, 50, 61, "② 붙어 있던 수비가 먼저 걷어내요"),
    move("m-cdm", 50, 55, 50, 61),
    move("mo-a7", 50, 52, 53, 60),
    pass("pc", 50, 61, 60, 88, "③ 걷어낸 공을 앞으로 이어 역습"),
    move("m-st1", 50, 91, 60, 88),
  ],
};

// ── 역습·압박·빌드업 (전체 코트, 우리 팀이 아래에서 위로 공격) ──

const counterFast: TacticsTemplate = {
  id: "counter-fast",
  category: "counter",
  title: "수비 후 빠른 역습",
  summary: "낮게 모여 지키다가 공을 뺏으면 곧바로 앞으로 보내요. 달릴 선수 여럿이 미리 준비하는 게 핵심이에요.",
  styleNote: `모리뉴·시메오네 스타일 — ${STYLE_DISCLAIMER}`,
  view: "full",
  tokens: [
    opp("og", 50, 8, "GK"),
    opp("o1", 20, 26), opp("o2", 40, 28), opp("o3", 60, 28), opp("o4", 80, 26),
    opp("o5", 26, 44), opp("o6", 44, 42), opp("o7", 58, 42), opp("o8", 74, 44),
    opp("o9", 44, 58), opp("o10", 58, 60),
    us("gk", "GK", 50, 92, "공을 잡으면 서두르지 말고 상황을 보고 길게 던지거나 차요."),
    us("lb", "LB", 18, 78, "낮은 위치에서 수비 간격을 지켜요. 역습이 시작되면 따라 올라가요."),
    us("cb1", "CB", 38, 80, "상대 공격수 가까이에서 수비 라인의 중심을 잡아요."),
    us("cb2", "CB", 62, 80, "상대 공격수 가까이에서 수비 라인의 중심을 잡아요."),
    us("rb", "RB", 82, 78, "낮은 위치에서 수비 간격을 지켜요. 역습이 시작되면 따라 올라가요."),
    us("lm", "LM", 20, 66, "공을 뺏으면 옆 공간으로 전속력으로 달려 올라가요."),
    us("cm1", "CM", 42, 68, "공을 뺏은 선수예요. 고개를 들고 가장 앞선 선수에게 바로 연결해요."),
    us("cm2", "CM", 58, 68, "뒤에 남아 상대의 두 번째 공격을 막아요."),
    us("rm", "RM", 80, 66, "반대쪽 옆 공간으로 크게 달려 올라가 선택지를 만들어요."),
    us("st1", "ST", 38, 52, "공을 받으러 나가 앞으로 가져가거나 옆 선수에게 열어줘요."),
    us("st2", "ST", 62, 52, "상대 뒤 공간으로 박스 한가운데까지 크게 달려 들어가요."),
    ball(42, 68),
  ],
  arrows: [
    pass("pa", 42, 68, 30, 40, "① 공을 뺏자마자 앞선 선수에게 곧바로 패스"),
    move("m-st1", 38, 52, 30, 40),
    move("m-lm", 20, 66, 22, 44),
    move("m-rm", 80, 66, 74, 40),
    move("mo-o5", 26, 44, 32, 43),
    move("mo-o6", 44, 42, 38, 44),
    pass("pb", 30, 40, 24, 20, "② 옆으로 달리는 선수에게 연결"),
    move("m-lm2", 22, 44, 24, 20),
    move("mo-o1", 20, 26, 21, 22),
    move("mo-o2", 40, 28, 30, 24),
    pass("pc", 24, 20, 50, 14, "③ 박스 안으로 크로스"),
    move("m-st2", 62, 52, 50, 14),
    move("mo-o3", 60, 28, 54, 20),
    pass("pd", 50, 14, 50, 5, "④ 골키퍼와 만나는 마무리 슈팅"),
  ],
};

const pressGegen: TacticsTemplate = {
  id: "press-gegen",
  category: "press",
  title: "공을 잃자마자 압박",
  summary: "공을 뺏기면 주변 선수들이 곧바로 몰려가 상대가 정리되기 전에 되찾고, 빈 공간으로 바로 연결해요.",
  styleNote: `클롭 스타일 — ${STYLE_DISCLAIMER}`,
  view: "full",
  tokens: [
    opp("og", 50, 8, "GK"),
    opp("o1", 20, 20), opp("o2", 40, 22), opp("o3", 60, 22), opp("o4", 80, 20),
    opp("o5", 30, 38), opp("o6", 46, 38), opp("o7", 60, 40), opp("o8", 72, 38),
    opp("o9", 40, 52), opp("o10", 58, 54),
    us("gk", "GK", 50, 84, "수비 라인 뒤 공간을 지켜요. 긴 공이 넘어오면 먼저 걷어내요."),
    us("lb", "LB", 22, 64, "라인을 같이 올려 상대가 공을 길게 못 차게 해요."),
    us("cb1", "CB", 40, 60, "라인을 같이 올려 상대 공격수를 가까이에서 막아요."),
    us("cb2", "CB", 60, 60, "라인을 같이 올려 상대 공격수를 가까이에서 막아요."),
    us("rb", "RB", 78, 64, "라인을 같이 올려 상대가 공을 길게 못 차게 해요."),
    us("lm", "LM", 28, 48, "공 쪽으로 가장 빨리 달려가 상대의 패스 길을 막아요."),
    us("cm1", "CM", 46, 46, "공을 가장 먼저 압박하고, 되찾으면 바로 앞으로 연결해요."),
    us("cm2", "CM", 56, 50, "압박한 선수 뒤를 받쳐 튀어나오는 공을 잡아요."),
    us("rm", "RM", 72, 48, "반대쪽에서 중앙으로 좁혀 들어와 간격을 줄여요."),
    us("st1", "ST", 38, 34, "공을 잃은 즉시 가까운 상대에게 달려가 압박해요."),
    us("st2", "ST", 60, 34, "공을 되찾으면 상대 뒤 공간으로 달려 들어가요."),
    ball(46, 38),
  ],
  arrows: [
    move("m-st1", 38, 34, 44, 37),
    move("m-cm1", 46, 46, 46, 41),
    move("m-lm", 28, 48, 40, 41),
    move("m-st2", 60, 34, 52, 37),
    move("mo-o6", 46, 38, 49, 39.5),
    move("mo-o5", 30, 38, 36, 38),
    move("mo-o7", 60, 40, 54, 41),
    pass("pa", 46, 38, 46, 41, "① 공을 잃자마자 가까운 선수들이 몰려가 되찾아요"),
    pass("pb", 46, 41, 50, 22, "② 되찾은 공을 바로 앞으로 연결"),
    move("m-st2b", 52, 37, 50, 22),
    move("mo-o2", 40, 22, 46, 25),
    move("mo-o3", 60, 22, 55, 24),
    move("m-st1b", 44, 37, 44, 26),
    pass("pc", 50, 22, 50, 5, "③ 상대가 정리되기 전에 슈팅"),
  ],
};

const buildup325: TacticsTemplate = {
  id: "buildup-325",
  category: "buildup",
  title: "3-2-5 빌드업",
  summary: "풀백이 안쪽으로 들어와 후방 3명과 중앙 2명을 만들고, 앞의 다섯 명은 하프스페이스(측면과 중앙 사이)를 차지해요.",
  styleNote: `과르디올라 스타일 — ${STYLE_DISCLAIMER}`,
  view: "full",
  tokens: [
    opp("og", 50, 8, "GK"),
    opp("o1", 16, 22), opp("o2", 38, 24), opp("o3", 62, 24), opp("o4", 84, 22),
    opp("o5", 20, 42), opp("o6", 40, 44), opp("o7", 60, 44), opp("o8", 80, 42),
    opp("o9", 42, 64), opp("o10", 58, 64),
    us("gk", "GK", 50, 92, "첫 패스를 시작해요. 상대가 압박하면 센터백에게 짧게 연결해요."),
    us("cb1", "CB", 36, 82, "공을 받아 침착하게 중앙의 미드필더에게 연결해요."),
    us("cb2", "CB", 64, 82, "공을 받을 준비를 하며 상대 공격수의 위치를 봐요."),
    us("lb", "LB", 14, 76, "안쪽으로 들어와 중앙 미드필더 옆에서 공을 받아요."),
    us("rb", "RB", 86, 76, "안쪽으로 내려와 센터백 옆에서 후방 3명 중 한 명이 돼요."),
    us("cdm", "CDM", 50, 66, "수비 라인 앞에서 공을 받아 방향을 바꿔 줘요."),
    us("cm1", "CM", 34, 58, "하프스페이스로 올라가 앞을 보고 공을 받아요."),
    us("cm2", "CM", 66, 58, "반대쪽 하프스페이스로 올라가 공격에 가담해요."),
    us("lw", "LW", 14, 40, "라인 끝까지 벌려 서서 수비를 넓게 벌려요."),
    us("st", "ST", 50, 34, "수비수 사이에 서서 앞으로 오는 공을 받아요."),
    us("rw", "RW", 86, 40, "라인 끝까지 벌려 서서 수비를 넓게 벌려요."),
    ball(50, 92),
  ],
  arrows: [
    pass("pa", 50, 92, 36, 82, "① 골키퍼가 센터백에게 짧게 연결"),
    move("m-rb", 86, 76, 66, 82),
    pass("pb", 36, 82, 50, 68, "② 중앙 미드필더에게 연결"),
    move("m-lb", 14, 76, 34, 66),
    move("m-cdm", 50, 66, 50, 68),
    move("mo-o9", 42, 64, 45, 71),
    move("mo-o10", 58, 64, 54, 72),
    pass("pc", 50, 68, 30, 48, "③ 하프스페이스의 미드필더에게 전진 패스"),
    move("m-cm1", 34, 58, 30, 48),
    move("m-cm2", 66, 58, 70, 46),
    move("mo-o5", 20, 42, 26, 46),
    move("mo-o6", 40, 44, 36, 46),
    pass("pd", 30, 48, 46, 28, "④ 앞의 다섯 명 쪽으로 연결"),
    move("m-st", 50, 34, 46, 28),
    move("mo-o2", 38, 24, 42, 27),
    move("mo-o3", 62, 24, 52, 27),
    move("m-lw", 14, 40, 30, 32),
  ],
};

// ── 모두 모으기 ──

export const TEMPLATES: TacticsTemplate[] = [
  cornerNear,
  cornerShort,
  cornerFar,
  cornerDefZonal,
  cornerDefHybrid,
  counterFast,
  pressGegen,
  buildup325,
];

// ── 보드로 만들기·좌우 반전 ──

let idSeq = 0;
const freshId = () => `${Date.now().toString(36)}${(idSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 템플릿의 말·화살표를 새 id로 복사 — 같은 템플릿으로 여러 번 만들어도 id가 겹치지 않는다 */
export function instantiateTemplate(t: TacticsTemplate): { tokens: Token[]; arrows: Arrow[] } {
  return {
    tokens: t.tokens.map(k => ({ ...k, id: freshId() })),
    arrows: t.arrows.map(a => ({ ...a, id: freshId() })),
  };
}

/**
 * 좌우 반전: 모든 말·화살표의 x를 100-x로 뒤집는다(코너 방향을 바꾸는 용도). 두 번 하면 원래대로.
 * 곡선 화살표는 휘는 방향이 반대로 바뀐다(곡선 모양을 계산하는 규칙 때문, 모양만 다를 뿐 도착점은 같다).
 */
export function mirrorBoard<T extends { tokens: Token[]; arrows: Arrow[] }>(b: T): T {
  return {
    ...b,
    tokens: b.tokens.map(k => ({ ...k, x: 100 - k.x })),
    arrows: b.arrows.map(a => ({ ...a, x1: 100 - a.x1, x2: 100 - a.x2 })),
  };
}
