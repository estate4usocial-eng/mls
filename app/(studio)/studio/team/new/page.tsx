import { redirect } from "next/navigation";

/** Invite now opens as a dialog on the team list. */
export default function NewTeamMemberRedirect() {
  redirect("/studio/team?invite=1");
}
