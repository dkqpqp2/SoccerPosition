import type { Metadata } from "next";
import { buildShareMetadata, getTacticsBoardPreview, joinDescription } from "@/lib/sharePreview";

// 페이지가 클라이언트 컴포넌트라 메타데이터는 같은 폴더의 layout에서 만든다 (카톡 미리보기용)
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const b = await getTacticsBoardPreview(id);
  if (!b) return { title: "공유된 전술판" };

  return buildShareMetadata(
    `${b.title} 전술판`,
    joinDescription([b.formationName, "움직임과 패스 흐름을 재생으로 확인해 보세요"], "SPM에서 공유한 전술판이에요."),
    `/share/tactics/${id}`,
  );
}

export default function ShareTacticsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
