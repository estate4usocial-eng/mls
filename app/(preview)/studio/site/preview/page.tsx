import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewCanvas } from "@/components/studio/site/PreviewCanvas";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SitePreviewPage() {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  return <PreviewCanvas />;
}
