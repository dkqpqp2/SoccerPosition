import { tokenLabelLayout } from "@/lib/tokenLabel";

// 칩 크기: 큰 화면 w-8(32px) / 반코트 w-7(28px), 테두리(2px씩)를 뺀 안쪽 지름
const FULL = { inner: 28, maxFont: 10 };
const HALF = { inner: 24, maxFont: 9 };

/** 전술판 선수 칩 안의 이름. 줄바꿈으로 깨지지 않게 글자 크기·줄을 맞춘다. */
export default function TokenLabel({ label, isHalf }: { label: string; isHalf: boolean }) {
  const { lines, font } = tokenLabelLayout(label, isHalf ? HALF : FULL);
  return (
    <span className="flex flex-col items-center" style={{ fontSize: font, lineHeight: 1 }}>
      {lines.map((l, i) => (
        <span key={i} className="whitespace-nowrap">{l}</span>
      ))}
    </span>
  );
}
