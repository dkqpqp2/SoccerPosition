// AI 호출 한 번을 "미리 차감 → 실행 → 실패하면 되돌리기"로 감싼다.
// supabase를 직접 가져오지 않고 차감/되돌리기 함수를 받아서(의존성 주입) 단독으로 테스트할 수 있다.

export type QuotaDeps = {
  reserve: () => Promise<"ok" | "limit" | "error">;
  release: () => Promise<void>;
};

export type QuotaResult<T> = { status: "ok"; value: T } | { status: "limit" } | { status: "error" };

/**
 * 한도가 남아 있을 때만 run을 실행한다. run이 던지면 차감을 되돌리고 원래 오류를 그대로 다시 던진다
 * (되돌리기가 실패해도 원래 오류를 가리지 않는다).
 */
export async function runWithQuota<T>(deps: QuotaDeps, run: () => Promise<T>): Promise<QuotaResult<T>> {
  const reserved = await deps.reserve();
  if (reserved === "limit") return { status: "limit" };
  if (reserved === "error") return { status: "error" };
  try {
    return { status: "ok", value: await run() };
  } catch (e) {
    await deps.release().catch(() => {});
    throw e;
  }
}
