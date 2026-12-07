import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TestimonialsEditor } from "@/components/studio/site/TestimonialsEditor";
import { requireStudioAccess } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Testimonials" };
export const dynamic = "force-dynamic";

export default async function StudioTestimonialsPage() {
  const session = await requireStudioAccess();
  if (!session?.user.isStaff) notFound();
  return <TestimonialsEditor />;
}
