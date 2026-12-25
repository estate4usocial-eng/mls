import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Eyebrow } from "@/components/ui/Badge";
import { ReadOnlyImage } from "@/components/resources/ReadOnlyImage";
import { ReadOnlyDocument } from "@/components/documents/ReadOnlyDocument";
import {
  fileTypeOf,
  formatFileSize,
  fileTypeLabel,
  getResource,
  type SiteResource,
} from "@/lib/api/resources";
import { formatDate } from "@/lib/utils/format";

export const revalidate = 300;

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const resource = await getResource(slug);
  if (!resource) return { title: "Resource not found" };
  return {
    title: resource.title,
    description: resource.description || `${resource.title} — a HomeAtlas guide.`,
    alternates: { canonical: `/resources/${resource.slug}` },
    openGraph: resource.coverImageUrl ? { images: [resource.coverImageUrl] } : undefined,
  };
}

/** Office files show in Microsoft's free online viewer; it needs a public https link. */
function officeViewerUrl(fileUrl: string) {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`;
}

/**
 * Documents are read on the page only: no Download or "Open in new tab", and
 * PDFs and images load through /api/resources/<slug>/file, so the storage
 * address never appears in the page.
 */
function Viewer({ resource }: { resource: SiteResource }) {
  const type = fileTypeOf(resource);
  const frameClass = "h-[75vh] min-h-[32rem] w-full rounded-surface border border-line bg-surface";
  const fileSrc = `/api/resources/${encodeURIComponent(resource.slug)}/file`;
  if (type === "pdf") {
    return <ReadOnlyDocument src={fileSrc} title={resource.title} />;
  }
  if (type === "image") {
    return <ReadOnlyImage src={fileSrc} alt={resource.title} />;
  }
  if ((type === "word" || type === "powerpoint" || type === "excel") && /^https:\/\//i.test(resource.fileUrl)) {
    if (!/\.csv(\?|$)/i.test(resource.fileName || resource.fileUrl)) {
      return <iframe src={officeViewerUrl(resource.fileUrl)} title={resource.title} className={frameClass} />;
    }
  }
  return (
    <div className="rounded-surface border border-line bg-surface-alt p-8 text-center">
      <p className="text-body text-ink">This file can&apos;t be shown here yet.</p>
      <p className="mt-1 text-small text-ink-muted">Contact us and we&apos;ll send you the details.</p>
    </div>
  );
}

export default async function ResourcePage({ params }: PageProps) {
  const { slug } = await params;
  const resource = await getResource(slug);
  if (!resource) notFound();
  // A link resource is a readable address for another page: send the visitor on.
  if (resource.kind === "link") {
    if (resource.linkUrl) redirect(resource.linkUrl);
    notFound();
  }
  if (!resource.fileUrl) notFound();

  const details = [
    fileTypeLabel(resource),
    formatFileSize(resource.fileSize),
    resource.publishedOn ? `Published ${formatDate(resource.publishedOn)}` : null,
  ].filter(Boolean);

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <nav aria-label="Breadcrumb" className="text-caption text-ink-subtle">
            {resource.section === "research" ? (
              <Link href="/research" className="hover:text-navy hover:underline">
                Research &amp; insights
              </Link>
            ) : (
              <Link href="/resources" className="hover:text-navy hover:underline">
                Resources &amp; guides
              </Link>
            )}
          </nav>
          {resource.tag ? <Eyebrow className="mt-4">{resource.tag}</Eyebrow> : null}
          <h1 className="mt-3 text-h1 text-ink">{resource.title}</h1>
          {resource.description ? (
            <p className="mt-2 max-w-3xl text-small text-ink-muted">{resource.description}</p>
          ) : null}
          <p className="mt-4 text-caption text-ink-subtle">{details.join(" · ")}</p>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        <Viewer resource={resource} />
      </div>
    </>
  );
}
