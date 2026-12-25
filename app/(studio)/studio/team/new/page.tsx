import { redirect } from "next/navigation";

/** Adding a teammate is a dialog on Security → Team. */
export default function NewTeamMemberRedirect() {
  redirect("/studio/security/team?add=1");
}
