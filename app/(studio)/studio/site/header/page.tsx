import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HeaderEditor } from "@/components/studio/site/ChromeEditors";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Header" };
export const dynamic = "force-dynamic";

export default async function StudioHeaderPage() {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  return <HeaderEditor />;
}
