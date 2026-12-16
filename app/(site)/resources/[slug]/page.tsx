import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { Eyebrow } from "@/components/ui/Badge";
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

function Viewer({ resource }: { resource: SiteResource }) {
  const type = fileTypeOf(resource);
  const frameClass = "h-[75vh] min-h-[32rem] w-full rounded-surface border border-line bg-surface";
  if (type === "pdf") {
    return <iframe src={resource.fileUrl} title={resource.title} className={frameClass} />;
  }
  if (type === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- uploaded guide image, any size
      <img src={resource.fileUrl} alt={resource.title} className="w-full rounded-surface border border-line" />
    );
  }
  if ((type === "word" || type === "powerpoint" || type === "excel") && /^https:\/\//i.test(resource.fileUrl)) {
    if (!/\.csv(\?|$)/i.test(resource.fileName || resource.fileUrl)) {
      return <iframe src={officeViewerUrl(resource.fileUrl)} title={resource.title} className={frameClass} />;
    }
  }
  return (
    <div className="rounded-surface border border-line bg-surface-alt p-8 text-center">
      <p className="text-body text-ink">This file can&apos;t be previewed in the browser.</p>
      <p className="mt-1 text-small text-ink-muted">Download it to open it on your device.</p>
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
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a
              href={resource.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={resource.fileName || undefined}
              className="inline-flex h-10 items-center gap-2 rounded-control bg-navy px-4 text-small font-semibold text-white hover:bg-navy-deep"
            >
              <Download className="h-4 w-4" aria-hidden /> Download
            </a>
            <a
              href={resource.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-control border border-line bg-surface px-4 text-small font-semibold text-ink hover:border-navy"
            >
              <ExternalLink className="h-4 w-4" aria-hidden /> Open in new tab
            </a>
            <span className="text-caption text-ink-subtle">{details.join(" · ")}</span>
          </div>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        <Viewer resource={resource} />
      </div>
    </>
  );
}
