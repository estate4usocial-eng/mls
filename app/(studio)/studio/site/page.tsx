import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomepageEditor } from "@/components/studio/site/HomepageEditor";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Homepage" };
export const dynamic = "force-dynamic";

export default async function StudioHomepagePage() {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  return <HomepageEditor />;
}
