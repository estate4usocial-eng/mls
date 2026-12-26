import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryManager } from "@/components/studio/CategoryManager";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { getBlogCategories } from "@/lib/api/blog";
import { can } from "@/lib/auth/permissions";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Blog categories" };
export const dynamic = "force-dynamic";

export default async function StudioCategoriesPage() {
  const session = await requireStudioPermission("blog.view");
  if (!session) notFound();

  const categories = await getBlogCategories({ cache: "no-store" });
  const canEdit = can(session.user, "blog.edit");
  const canDelete = can(session.user, "blog.delete");

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="Blog categories"
        description="Fix a category's name and every post and link updates with it. Old category links keep working: they redirect to the corrected one."
      />
      <CategoryManager initial={categories} canEdit={canEdit} canDelete={canDelete} />
    </div>
  );
}
