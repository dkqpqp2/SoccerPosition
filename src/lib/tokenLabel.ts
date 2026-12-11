/**
 * 전술판 선수 칩(작은 원) 안에 이름을 어떻게 놓을지 정한다.
 * 이름이 칩 폭보다 길면 브라우저가 글자 단위로 줄바꿈해 "정성/훈"처럼 깨지므로,
 * 한 줄로 들어가는 가장 큰 글자 크기를 먼저 찾고, 너무 작아지면 균형 잡힌 두 줄로 나눈다.
 */
export interface TokenLabelLayout {
  lines: string[];
  font: number; // px
}

const MIN_ONE_LINE_FONT = 8; // 한 줄은 이 크기 이상일 때만 (그보다 작으면 두 줄이 더 읽기 좋다)
const MIN_FONT = 7;
const EPS = 1e-9;

// 한글·한자 등은 글자 폭이 1em, 영문·숫자·기호는 평균 0.6em으로 본다
function charWidth(ch: string): number {
  return ch.charCodeAt(0) >= 0x1100 ? 1 : 0.6;
}

function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += charWidth(ch);
  return w;
}

/** inner: 칩 안쪽 지름(px, 테두리 제외). maxFont: 기본 글자 크기(px). */
export function tokenLabelLayout(label: string, opts: { inner: number; maxFont: number }): TokenLabelLayout {
  const { inner, maxFont } = opts;
  const text = label.trim();
  const chars = [...text];
  if (chars.length === 0) return { lines: [""], font: maxFont };

  const fit = (w: number) => Math.min(maxFont, Math.floor(inner / w + EPS));

  // 1) 한 줄
  const oneLine = fit(textWidth(text));
  if (oneLine >= MIN_ONE_LINE_FONT) return { lines: [text], font: oneLine };

  // 2) 두 줄: 가장 폭이 고른 지점에서 나눈다
  if (chars.length >= 2) {
    let best: { a: string; b: string; w: number } | null = null;
    for (let i = 1; i < chars.length; i++) {
      const a = chars.slice(0, i).join("");
      const b = chars.slice(i).join("");
      const w = Math.max(textWidth(a), textWidth(b));
      if (!best || w <= best.w) best = { a, b, w }; // 동점이면 첫 줄이 긴 쪽(3+2)
    }
    if (best) {
      const font = Math.min(fit(best.w), Math.floor(inner / 2 + EPS)); // 두 줄 높이도 칩 안에 들어가야 함
      if (font >= MIN_FONT) return { lines: [best.a, best.b], font };
    }
  }

  // 3) 그래도 길면 최소 크기로 두 줄을 채우고 끝을 "…"로 줄인다
  const maxW = inner / MIN_FONT;
  const lines: string[] = [""];
  let cur = 0;
  let truncated = false;
  for (const ch of chars) {
    const cw = charWidth(ch);
    if (cur + cw > maxW + EPS) {
      if (lines.length === 2) { truncated = true; break; }
      lines.push("");
      cur = 0;
    }
    lines[lines.length - 1] += ch;
    cur += cw;
  }
  if (truncated) {
    let last = [...lines[1]];
    while (last.length > 0 && textWidth(last.join("")) + charWidth("…") > maxW + EPS) last.pop();
    lines[1] = last.join("") + "…";
  }
  return { lines, font: MIN_FONT };
}
