import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TestimonialsEditor } from "@/components/studio/site/TestimonialsEditor";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Testimonials" };
export const dynamic = "force-dynamic";

export default async function StudioTestimonialsPage() {
  const session = await requireStudioPermission("site_content.view");
  if (!session) notFound();
  return <TestimonialsEditor />;
}
