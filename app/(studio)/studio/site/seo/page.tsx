import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SeoEditor } from "@/components/studio/site/ChromeEditors";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "SEO" };
export const dynamic = "force-dynamic";

export default async function StudioSeoPage() {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  return <SeoEditor />;
}
