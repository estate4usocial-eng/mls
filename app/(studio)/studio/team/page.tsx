import { notFound, redirect } from "next/navigation";
import { requireStudioPermission } from "@/lib/auth/session";

type PageProps = { searchParams: Promise<{ invite?: string; added?: string }> };

/**
 * Team management moved to Security → Team (roles and permissions). Old links
 * and bookmarks land there; `?invite=1` still opens the add-member dialog.
 */
export default async function StudioTeamRedirect({ searchParams }: PageProps) {
  if (!(await requireStudioPermission("team.view"))) notFound();
  const params = await searchParams;
  redirect(params.invite === "1" ? "/studio/security/team?add=1" : "/studio/security/team");
}
