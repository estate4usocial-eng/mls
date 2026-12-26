import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PostListTable } from "@/components/studio/PostListTable";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { Banner } from "@/components/studio/ui/Banner";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { listStudioPosts, type StudioPost } from "@/lib/api/studio";
import { can } from "@/lib/auth/permissions";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Posts" };

// Always fresh: an author who just saved must see their change, not a cache.
export const dynamic = "force-dynamic";

export default async function StudioPostsPage() {
  const session = await requireStudioPermission("blog.view");
  if (!session) notFound();

  let posts: StudioPost[];
  let error: string | null = null;
  try {
    posts = await listStudioPosts(session.token);
  } catch {
    posts = [];
    error = "We couldn't load your posts. Refresh to try again.";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="Blog posts"
        description="Write, schedule and publish articles. Drafts stay private until you publish."
        actions={
          can(session.user, "blog.add") ? (
            <StudioLinkButton href="/studio/posts/new" size="md">
              <Plus className="h-4 w-4" aria-hidden />
              New post
            </StudioLinkButton>
          ) : undefined
        }
      />
      {error ? <Banner tone="critical">{error}</Banner> : <PostListTable posts={posts} />}
    </div>
  );
}
