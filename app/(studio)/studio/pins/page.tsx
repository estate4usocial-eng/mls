import { notFound, redirect } from "next/navigation";
import { requireStudioPermission } from "@/lib/auth/session";

/** /studio/pins opens the first homepage rail. */
export default async function PinsIndexPage() {
  if (!(await requireStudioPermission("listings.view"))) notFound();
  redirect("/studio/featured");
}
