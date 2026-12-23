import { revalidatePath, revalidateTag } from "next/cache";
import { purgeProxyCache } from "@/lib/api/proxyCache";
import { PRECON_TAG, preconTag } from "@/lib/precon/cache";

export { PRECON_TAG, preconTag };

/**
 * Drop cached public pages + upstream answers after a Studio pre-con change.
 * Path revalidation alone is not enough: detail pages also use a 5-minute
 * fetch cache and the browser proxy keeps precon-properties responses for up
 * to 10 minutes.
 */
export function revalidatePreconPages(id?: number | string | null) {
  revalidateTag(PRECON_TAG, { expire: 0 });
  if (id != null && id !== "") revalidateTag(preconTag(id), { expire: 0 });
  // Server Components call the backend directly; client rails go through the
  // same-origin proxy — purge both so the next view is not a pre-edit copy.
  purgeProxyCache("/api/mls/precon-properties");
  revalidatePath("/property/[listingKey]", "page");
  revalidatePath("/listings");
  revalidatePath("/");
}

/** Assignment pages read approved submissions and their project links. */
export function revalidateAssignmentPages() {
  revalidatePath("/property/[listingKey]", "page");
  revalidatePath("/listings");
  purgeProxyCache("/api/mls/listing-submissions/public");
}
