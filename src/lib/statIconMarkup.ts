// 통계 화면 레트로 엠블럼 아이콘의 SVG 내부 마크업 (viewBox 0 0 32 32, 색 고정).
// 방패 + 금테 안에 크림색 그림을 넣는 스타일. 고정된 문자열이라 컴포넌트에서 그대로 꽂아 쓴다.

const NAVY = "#0c1424";
const GOLD = "#d6a84a";
const GOLD_LIGHT = "#f0cf7a";
const CREAM = "#f4ead0";

const SHIELD =
  `<path d="M16 1.6l12 3.2v10.4c0 7.6-5 12.6-12 15.2C9 27.8 4 22.8 4 15.2V4.8z" fill="${NAVY}" stroke="${GOLD}" stroke-width="1.7" stroke-linejoin="round"/>` +
  `<path d="M16 4l9.6 2.6v8.6c0 6.2-4 10.4-9.6 12.6C10.4 25.6 6.4 21.4 6.4 15.2V6.6z" fill="none" stroke="${GOLD}" stroke-opacity=".45" stroke-width=".6"/>`;

/** 골: 골대 + 공 */
const GOAL =
  `<path d="M9.5 20.5V9.5h13v11" fill="none" stroke="${CREAM}" stroke-width="1.6" stroke-linejoin="round"/>` +
  `<path d="M13.8 9.5v11M18.2 9.5v11M9.5 13.2h13M9.5 16.8h13" stroke="${CREAM}" stroke-opacity=".4" stroke-width=".6"/>` +
  `<circle cx="16" cy="19.5" r="4.4" fill="${CREAM}" stroke="${NAVY}" stroke-width="1"/>` +
  `<path d="M16 17.9L17.52 19L16.94 20.8H15.06L14.48 19z" fill="${NAVY}"/>` +
  `<path d="M16 17.9V16.4M17.5 19l1.5-.5M16.9 20.8l1 1.3M15.1 20.8l-1 1.3M14.5 19l-1.5-.5" stroke="${NAVY}" stroke-width=".8" stroke-linecap="round"/>`;

/** 어시: 축구화 + 공 */
const ASSIST =
  `<g transform="translate(3.9 3.2) scale(.8)">` +
  `<path d="M6.5 14.2h4.6l1.4 3.2 5.2 1.6c2.5.8 4.3 1.8 4.3 3.5v.9H6.5z" fill="${CREAM}"/>` +
  `<path d="M12.6 17.6l-1 1.4M15 18.4l-1 1.4M17.4 19.2l-.9 1.3" stroke="${NAVY}" stroke-width="1.1" stroke-linecap="round"/>` +
  `<path d="M8.4 23.7v1.8M12.2 23.7v1.8M16 23.7v1.8M19.8 23.7v1.8" stroke="${CREAM}" stroke-width="1.8" stroke-linecap="round"/>` +
  `</g>` +
  `<circle cx="21.6" cy="10.8" r="3.3" fill="${CREAM}" stroke="${NAVY}" stroke-width=".9"/>` +
  `<path d="M21.6 9.5L22.8 10.4l-.5 1.4h-1.4L20.4 10.4z" fill="${NAVY}"/>` +
  `<path d="M8.6 10.2h3.8M9.6 12h2.8" stroke="${GOLD}" stroke-width=".9" stroke-linecap="round"/>`;

/** 참석률: 사람들 + 체크 */
const ATTEND =
  `<circle cx="16" cy="11" r="2.7" fill="${CREAM}"/>` +
  `<path d="M10.6 21.4c0-3.1 2.3-5.4 5.4-5.4s5.4 2.3 5.4 5.4z" fill="${CREAM}"/>` +
  `<circle cx="9.6" cy="13.6" r="2" fill="${CREAM}" fill-opacity=".85"/>` +
  `<path d="M6 21c0-2.3 1.7-4 3.8-4 .8 0 1.5.2 2.1.6-1 1-1.6 2.2-1.6 3.4z" fill="${CREAM}" fill-opacity=".85"/>` +
  `<circle cx="22.4" cy="13.6" r="2" fill="${CREAM}" fill-opacity=".85"/>` +
  `<path d="M26 21c0-2.3-1.7-4-3.8-4-.8 0-1.5.2-2.1.6 1 1 1.6 2.2 1.6 3.4z" fill="${CREAM}" fill-opacity=".85"/>` +
  `<path d="M12.6 24.2l2.6 2.4 4.4-4.6" fill="none" stroke="${GOLD_LIGHT}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;

/** 골키퍼: 장갑 + 공 */
const KEEPER =
  `<g transform="translate(6.1 3.9) scale(.85)">` +
  `<path d="M6.2 12V6.4a1.3 1.3 0 012.6 0V9h.8V4.4a1.3 1.3 0 012.6 0V9h.8V5a1.3 1.3 0 012.6 0V9h.8V7a1.3 1.3 0 012.6 0v7.2c0 3.2-1.9 5-4.6 5h-1.4c-2.2 0-3.7-.9-4.8-2.4L4.3 13.2a1.3 1.3 0 011.9-1.6z" fill="${CREAM}" stroke="${NAVY}" stroke-width=".8" stroke-linejoin="round"/>` +
  `<path d="M9.6 9.8v2M12.2 9.8v2M14.8 9.8v2" stroke="${NAVY}" stroke-width=".7" stroke-linecap="round"/>` +
  `<rect x="7.2" y="18.6" width="9.6" height="3.2" rx=".9" fill="${GOLD}" stroke="${NAVY}" stroke-width=".7"/>` +
  `</g>` +
  `<circle cx="22" cy="21" r="3.1" fill="${CREAM}" stroke="${NAVY}" stroke-width=".9"/>` +
  `<path d="M22 19.8l1.1.8-.4 1.3h-1.4l-.4-1.3z" fill="${NAVY}"/>`;

export type StatIconName = "goal" | "assist" | "attend" | "keeper";

export const STAT_ICON_MARKUP: Record<StatIconName, string> = {
  goal: SHIELD + GOAL,
  assist: SHIELD + ASSIST,
  attend: SHIELD + ATTEND,
  keeper: SHIELD + KEEPER,
};
