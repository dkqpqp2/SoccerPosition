// 전술판 "AI 제목": 감독·코치가 만들어 둔 전략(포메이션, 상대 압박, 전술 설명, 선수 역할 메모, 단계 설명)과
// 지금 적어 둔 제목을 보고 정돈된 제목 후보를 제안해 달라는 요청문을 만들고, 돌아온 답을 후보 목록으로 정리한다.
// 서버/브라우저 어디서든 쓸 수 있게 순수 함수만 둔다(React·DB·AI 호출 없음).
// 선수 이름은 제목에 필요 없으므로 AI에 보내지 않는다.

import { PRESS_LABELS, type BoardView, type PressLevel } from "@/lib/tacticsBoard";

export const MAX_TITLE_SUGGESTION = 24; // 후보 하나의 최대 글자 수 (이보다 길면 띄어쓰기 경계에서 자른다)
const TITLE_TARGET_LENGTH = 18; // AI에게 요청하는 글자 수. 조금 넘겨도 잘리지 않게 최대보다 작게 요청한다
export const TITLE_SUGGESTION_COUNT = 3;

const MAX_DESCRIPTION_SENT = 600;
const MAX_PLAYERS_LISTED = 30;
const MAX_STEPS_LISTED = 20;

interface TitleToken { team?: unknown; pos?: unknown; note?: unknown }
interface TitleArrow { type?: unknown; caption?: unknown }

export interface TitleInput {
  currentTitle: string;
  formation: string;
  view: BoardView;
  press: PressLevel;
  description: string;
  tokens: TitleToken[];
  arrows: TitleArrow[];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function buildTitlePrompt(input: TitleInput): string {
  // 포지션 + 역할 메모만 보낸다(선수 이름 제외). 메모가 있는 선수만 줄로 만든다.
  const roles = input.tokens
    .filter(t => t.team === "us")
    .slice(0, MAX_PLAYERS_LISTED)
    .map(t => ({ pos: str(t.pos, 10), note: str(t.note, 80) }))
    .filter(r => r.note)
    .map(r => `- ${r.pos || "선수"}: ${r.note}`);
  const steps = input.arrows
    .map(a => str(a.caption, 60))
    .filter(Boolean)
    .slice(0, MAX_STEPS_LISTED)
    .map(c => `- ${c}`);
  const passes = input.arrows.filter(a => a.type === "pass").length;
  const moves = input.arrows.filter(a => a.type === "move").length;

  const situation = input.view === "half"
    ? "한쪽 골대만 보이는 반코트 화면의 세트피스(코너킥 등) 전술입니다."
    : "전체 코트 화면의 전술입니다.";
  const press = input.view === "half" ? "" : `\n상대 압박 강도: ${PRESS_LABELS[input.press] ?? "없음"}`;

  return `당신은 축구/풋살 팀 감독·코치가 만든 전술판에 붙일 제목을 제안하는 어시스턴트입니다.
제목은 카카오톡으로 공유할 때 카드 제목으로 보이므로, 짧고 정돈되어 전문적으로 보여야 합니다.

감독이 지금 적어 둔 제목(없을 수 있음): ${str(input.currentTitle, 60) || "(없음)"}
포메이션/종류: ${str(input.formation, 40) || "(없음)"}
${situation}${press}
화살표: 패스 ${passes}개, 움직임 ${moves}개

전술 설명(감독이 쓴 글):
${str(input.description, MAX_DESCRIPTION_SENT) || "(없음)"}

선수 역할 메모:
${roles.join("\n") || "(없음)"}

전술 진행 단계 설명:
${steps.join("\n") || "(없음)"}

제목 규칙:
- 위 내용에서 확인되는 것만 근거로 하고, 없는 내용·선수 이름·상대 팀 이름을 지어내지 마세요.
- 감독이 적어 둔 제목이 있으면 그 뜻을 살려 더 정돈된 표현으로 바꾸세요. 없으면 전술의 핵심(언제 어떻게 공격·수비하는지)을 담으세요.
- 한국어 명사구로 ${TITLE_TARGET_LENGTH}자 이내. 마침표·이모지·따옴표·번호는 쓰지 마세요.
- 서로 다른 느낌으로 ${TITLE_SUGGESTION_COUNT}개를 제안하세요.
- 아래 JSON 형식으로만 출력하세요. 설명이나 인사말은 붙이지 마세요.
{"titles":["제목1","제목2","제목3"]}`;
}

function cleanOne(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/^\s*(?:[-•*·]+|\d+\s*[.)])\s*/, "") // 글머리표·번호
    .replace(/[*_`#]/g, "") // 마크다운 기호
    .replace(/^["'“”‘’「」]+|["'“”‘’「」]+$/g, "") // 앞뒤 따옴표
    .replace(/\s+/g, " ")
    .trim();
}

/** 최대 글자 수를 넘으면 띄어쓰기 경계에서 자른다(단어 중간에서 끊기면 제목이 어색해진다). 띄어쓰기가 없으면 그냥 자른다. */
function fitTitle(t: string): string {
  if (t.length <= MAX_TITLE_SUGGESTION) return t;
  const head = t.slice(0, MAX_TITLE_SUGGESTION);
  // t[MAX]가 공백이면 head가 단어 경계에서 끝난 것
  if (t[MAX_TITLE_SUGGESTION] === " ") return head.trim();
  const lastSpace = head.lastIndexOf(" ");
  return (lastSpace > 0 ? head.slice(0, lastSpace) : head).trim();
}

/** AI 답에서 제목 후보를 뽑는다: JSON({"titles":[...]})을 먼저 읽고, 아니면 줄 단위로. 중복·빈 값 제거, 최대 3개 */
export function parseTitleSuggestions(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  const text = raw.trim().replace(/^```[a-z]*\s*/i, "").replace(/```\s*$/, "").trim();

  let candidates: unknown[] | null = null;
  try {
    const parsed: unknown = JSON.parse(text);
    const titles = parsed && typeof parsed === "object" ? (parsed as { titles?: unknown }).titles : undefined;
    if (Array.isArray(titles)) candidates = titles;
    else if (typeof titles === "string") candidates = [titles];
  } catch {
    // 중간에 잘려 깨진 JSON이면 후보로 쓸 수 없다. 그 밖의 글은 줄 단위로 처리
    if (/^[{[]/.test(text)) return [];
  }
  if (!candidates) candidates = text.split(/\r?\n/);

  const out: string[] = [];
  for (const c of candidates) {
    const t = fitTitle(cleanOne(c));
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= TITLE_SUGGESTION_COUNT) break;
  }
  return out;
}
