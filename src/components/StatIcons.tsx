// 통계 화면용 레트로 엠블럼 아이콘(방패 + 금테). 모양은 statIconMarkup.ts에 있고 색은 고정이다.
// 작은 크기에서는 그림이 뭉개지므로 16px 아래로는 쓰지 말고, 탭·뱃지는 20px 안팎으로 쓴다.
import { STAT_ICON_MARKUP, type StatIconName } from "@/lib/statIconMarkup";

export interface StatIconProps {
  size?: number;
  className?: string;
}

function Emblem({ name, size = 24, className }: StatIconProps & { name: StatIconName }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: STAT_ICON_MARKUP[name] }}
    />
  );
}

/** 골: 골대 + 공 */
export const GoalIcon = (p: StatIconProps) => <Emblem name="goal" {...p} />;
/** 어시: 축구화 + 공 */
export const AssistIcon = (p: StatIconProps) => <Emblem name="assist" {...p} />;
/** 참석률: 사람들 + 체크 */
export const AttendIcon = (p: StatIconProps) => <Emblem name="attend" {...p} />;
/** 골키퍼: 장갑 + 공 */
export const KeeperIcon = (p: StatIconProps) => <Emblem name="keeper" {...p} />;
