// 전술 설명 "AI 다듬기": 감독·코치가 대충 쓴 설명과 전술판 정보(선수 역할 메모, 단계 설명)를 모아
// 선수들이 읽기 쉬운 글로 다듬어 달라는 요청문을 만들고, 돌아온 글을 정리한다.
// 서버/브라우저 어디서든 쓸 수 있게 순수 함수만 둔다(React·DB·AI 호출 없음).

import { MAX_DESCRIPTION, type BoardView } from "@/lib/tacticsBoard";

const MAX_INPUT_TEXT = 1000; // 코치가 쓴 글 중 AI에 보내는 최대 글자 수
const MAX_PLAYERS_LISTED = 30;
const MAX_STEPS_LISTED = 20;

interface PolishToken { team?: unknown; label?: unknown; pos?: unknown; note?: unknown }
interface PolishArrow { type?: unknown; caption?: unknown }

export interface PolishInput {
  title: string;
  formation: string;
  view: BoardView;
  text: string;
  tokens: PolishToken[];
  arrows: PolishArrow[];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function buildPolishPrompt(input: PolishInput): string {
  const players = input.tokens
    .filter(t => t.team === "us")
    .slice(0, MAX_PLAYERS_LISTED)
    .map(t => {
      const name = str(t.label, 20) || str(t.pos, 10) || "(이름 없음)";
      const pos = str(t.pos, 10);
      const note = str(t.note, 80);
      return `- ${name}${pos && pos !== name ? ` (${pos})` : ""}${note ? `: ${note}` : ""}`;
    });
  const steps = input.arrows
    .map(a => str(a.caption, 60))
    .filter(Boolean)
    .slice(0, MAX_STEPS_LISTED)
    .map(c => `- ${c}`);

  const situation = input.view === "half"
    ? "한쪽 골대만 보이는 반코트 화면의 세트피스(코너킥 등) 전술입니다."
    : "전체 코트 화면의 전술입니다.";

  return `당신은 축구/풋살 팀 감독·코치가 선수들에게 전술을 전달하는 글을 다듬어 주는 어시스턴트입니다.
감독이 현장에 없어도 선수들이 이 글만 읽고 자기가 할 일을 이해할 수 있어야 합니다.

전술 이름: ${str(input.title, 40) || "(이름 없음)"}
포메이션/종류: ${str(input.formation, 40) || "(미정)"}
${situation}

우리 선수별 역할 메모(감독이 전술판에 적어 둔 것):
${players.join("\n") || "(없음)"}

전술 진행 단계 설명:
${steps.join("\n") || "(없음)"}

감독이 쓴 설명(다듬을 원문):
"""
${input.text.slice(0, MAX_INPUT_TEXT)}
"""

다듬는 규칙:
- 원문의 뜻을 바꾸지 말고, 위에 없는 내용은 지어내지 마세요. 없는 선수 이름·상황·지시를 추가하면 안 됩니다.
- 선수가 읽기 쉬운 부드러운 존댓말 한국어로, 짧은 문장으로 쓰세요.
- 가능하면 "상황(언제 쓰는 전술인지)", "각자 할 일", "꼭 지킬 점" 순서로 줄을 나누세요. 내용이 적으면 억지로 채우지 마세요.
- 마크다운 기호(#, **, 표)는 쓰지 말고 줄바꿈과 "•" 글머리표만 쓰세요.
- 전체 ${MAX_DESCRIPTION - 200}자 이내로 쓰세요.
- 다듬은 글 본문만 출력하세요. 설명이나 인사말은 붙이지 마세요.`;
}

/** AI 응답에서 코드블록 표시를 걷어내고 설명 최대 길이로 자른다 */
export function cleanPolished(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^```[a-z]*\s*/i, "").replace(/```\s*$/, "").trim().slice(0, MAX_DESCRIPTION);
}
