// 통계 화면용 축구 아이콘. 기본 라인 아이콘 대신 종목에 맞는 모양으로 직접 그렸다.
// 색은 currentColor를 따라가고, lucide 아이콘과 같은 props(size, strokeWidth, className)를 받는다.

export interface StatIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

function Svg({ size = 16, className, children }: StatIconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** 골: 축구공 */
export function GoalIcon(props: StatIconProps) {
  const sw = props.strokeWidth ?? 1.6;
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9.2" strokeWidth={sw} />
      <path d="M12 7.6l3.9 2.8-1.5 4.6H9.6l-1.5-4.6z" fill="currentColor" stroke="none" />
      <path d="M12 7.6V3M15.9 10.4l4.4-1.4M14.4 15l2.7 3.8M9.6 15l-2.7 3.8M8.1 10.4L3.7 9" strokeWidth={sw} />
    </Svg>
  );
}

/** 어시: 축구화 (측면) */
export function AssistIcon(props: StatIconProps) {
  const sw = props.strokeWidth ?? 1.6;
  return (
    <Svg {...props}>
      <path d="M3.2 7.6h5l1.5 3.6 5.2 1.6c3.2 1 5.6 2.2 5.6 4.4v1.2H3.2z" fill="currentColor" fillOpacity="0.22" strokeWidth={sw} />
      <path d="M10.4 12.2l-1.1 1.6M13.2 13.1l-1.1 1.6M16 14l-1 1.5" strokeWidth={sw} />
      <path d="M6 20.8v-1.7M10.6 20.8v-1.7M15.2 20.8v-1.7M19.4 20.8v-1.7" strokeWidth={sw + 0.6} />
    </Svg>
  );
}

/** 참석률: 유니폼 */
export function AttendIcon(props: StatIconProps) {
  const sw = props.strokeWidth ?? 1.6;
  return (
    <Svg {...props}>
      <path
        d="M8.6 3.2L3 6l1.9 4.4 2.1-.9V20.2h10V9.5l2.1.9L21 6l-5.6-2.8c-.5 1.4-1.9 2.3-3.4 2.3s-2.9-.9-3.4-2.3z"
        fill="currentColor"
        fillOpacity="0.22"
        strokeWidth={sw}
      />
      <path d="M9.6 13.6l1.9 1.9 3.1-3.6" strokeWidth={sw + 0.2} />
    </Svg>
  );
}

/** 골키퍼: 장갑 */
export function KeeperIcon(props: StatIconProps) {
  const sw = props.strokeWidth ?? 1.6;
  return (
    <Svg {...props}>
      <path
        d="M6.2 12V6.4a1.3 1.3 0 012.6 0V9h.8V4.4a1.3 1.3 0 012.6 0V9h.8V5a1.3 1.3 0 012.6 0V9h.8V7a1.3 1.3 0 012.6 0v7.2c0 3.2-1.9 5-4.6 5h-1.4c-2.2 0-3.7-.9-4.8-2.4L4.3 13.2a1.3 1.3 0 011.9-1.6z"
        fill="currentColor"
        fillOpacity="0.22"
        strokeWidth={sw}
      />
      <path d="M9 21.2h6.4" strokeWidth={sw + 0.8} />
    </Svg>
  );
}
