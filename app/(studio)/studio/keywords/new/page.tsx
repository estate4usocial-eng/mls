import { notFound, redirect } from "next/navigation";
import { requireStudioPermission } from "@/lib/auth/session";

/** Create now opens as a dialog on the keyword list. */
export default async function NewKeywordSearchRedirect() {
  if (!(await requireStudioPermission("site_content.edit"))) notFound();
  redirect("/studio/keywords?create=1");
}
