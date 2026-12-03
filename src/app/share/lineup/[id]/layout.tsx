import type { Metadata } from "next";
import { buildShareMetadata, formatKoDate, getLineupPreview, joinDescription } from "@/lib/sharePreview";

// 페이지가 클라이언트 컴포넌트라 메타데이터는 같은 폴더의 layout에서 만든다 (카톡 미리보기용, 선수 이름은 넣지 않음)
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const l = await getLineupPreview(id);
  if (!l) return { title: "공유된 라인업" };

  return buildShareMetadata(
    `${l.name} 라인업`,
    joinDescription([l.match?.title, formatKoDate(l.match?.match_date)], "SPM에서 공유한 야구 라인업이에요. 타순과 수비 포지션을 확인해 보세요."),
    `/share/lineup/${id}`,
  );
}

export default function ShareLineupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
