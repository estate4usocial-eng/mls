import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialsContactEditor } from "@/components/studio/site/ChromeEditors";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Socials and contact" };
export const dynamic = "force-dynamic";

export default async function StudioSocialsPage() {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  return <SocialsContactEditor />;
}
