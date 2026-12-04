import { revalidatePath } from "next/cache";

/**
 * Drop cached public pages after a Studio pre-con / assignment change. Their
 * details live under /property/ (pre-con and assignments share it with MLS
 * listings); the home page carries the pre-con and assignment rails, and
 * /listings browses both.
 */
export function revalidatePreconPages() {
  revalidatePath("/property/[listingKey]", "page");
  revalidatePath("/listings");
  revalidatePath("/");
}

/** Assignment pages read approved submissions and their project links. */
export function revalidateAssignmentPages() {
  revalidatePath("/property/[listingKey]", "page");
  revalidatePath("/listings");
}
