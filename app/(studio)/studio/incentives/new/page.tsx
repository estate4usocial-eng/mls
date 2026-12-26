import { notFound, redirect } from "next/navigation";
import { requireStudioPermission } from "@/lib/auth/session";

/** Create now opens as a dialog on the list. */
export default async function NewIncentiveRedirect() {
  if (!(await requireStudioPermission("promotions.add"))) notFound();
  redirect("/studio/incentives?create=1");
}
