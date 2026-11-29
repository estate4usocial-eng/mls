import { redirect } from "next/navigation";

/** Create now opens as a dialog on the list. */
export default function NewIncentiveRedirect() {
  redirect("/studio/incentives?create=1");
}
