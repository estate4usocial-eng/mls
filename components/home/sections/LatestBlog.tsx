"use client";

import { PostCard } from "@/components/blog/BlogPostList";
import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/States";
import { getBlogPosts, type BlogPost } from "@/lib/api/blog";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";

/** Posts shown on the homepage; /blog lists them all. */
const HOMEPAGE_POSTS = 3;

/**
 * "Latest from the blog" — the newest published blog posts, below Research &
 * Insights. Heading copy is edited in Studio → Homepage; the posts come from
 * the blog. Hidden when nothing is published.
 */
export function LatestBlog({ content }: { content?: Record<string, unknown> }) {
  const { data: posts = [], isPending } = useMlsQuery<BlogPost[]>(
    ["home", "latest-blog", HOMEPAGE_POSTS],
    () => getBlogPosts(HOMEPAGE_POSTS),
    [],
  );

  if (!isPending && posts.length === 0) return null;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "From the blog")}
      title={textOf(content, "title", "Latest from the Blog")}
      description={textOf(content, "description", "Market updates, buying and selling guides, and news from our team.")}
      action={{
        label: textOf(content, "actionLabel", "All articles"),
        href: textOf(content, "actionHref", "/blog"),
      }}
    >
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {isPending
          ? Array.from({ length: HOMEPAGE_POSTS }).map((_, i) => (
              <li key={i}>
                <Skeleton className="h-72" />
              </li>
            ))
          : posts.slice(0, HOMEPAGE_POSTS).map((post) => (
              <li key={post.id}>
                <PostCard post={post} heading="h3" />
              </li>
            ))}
      </ul>
    </Section>
  );
}
