import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostEditor } from "@/components/studio/PostEditor";
import { getBlogCategories } from "@/lib/api/blog";
import { getStudioPost } from "@/lib/api/studio";
import { requireStudioPermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/studio/posts/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Edit · ${slug}` };
}

export default async function EditPostPage({ params }: PageProps<"/studio/posts/[slug]">) {
  const session = await requireStudioPermission("blog.view");
  if (!session) notFound();

  const { slug } = await params;

  const [post, categories] = await Promise.all([
    getStudioPost(session.token, slug).catch(() => null),
    getBlogCategories({ cache: "no-store" }),
  ]);

  if (!post) notFound();

  return <PostEditor post={post} categories={categories} />;
}
