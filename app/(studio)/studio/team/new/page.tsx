import { notFound, redirect } from "next/navigation";
import { requireStudioPermission } from "@/lib/auth/session";

/** Adding a teammate is a dialog on Security → Team. */
export default async function NewTeamMemberRedirect() {
  if (!(await requireStudioPermission("team.add"))) notFound();
  redirect("/studio/security/team?add=1");
}
