import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KeywordsEditor } from "@/components/studio/site/KeywordsEditor";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Keyword searches" };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ create?: string }> };

export default async function StudioKeywordsPage({ searchParams }: PageProps) {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  const params = await searchParams;
  return <KeywordsEditor openCreateOnMount={params.create === "1"} />;
}
