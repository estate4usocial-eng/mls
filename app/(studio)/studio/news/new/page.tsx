import { notFound, redirect } from "next/navigation";
import { requireStudioPermission } from "@/lib/auth/session";

/** News is no longer added by hand; old links land on the list. */
export default async function NewNewsRedirect() {
  if (!(await requireStudioPermission("news.view"))) notFound();
  redirect("/studio/news");
}
