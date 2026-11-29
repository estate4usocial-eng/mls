import { redirect } from "next/navigation";

/** Create now opens as a dialog on the list. */
export default function NewPartnerRedirect() {
  redirect("/studio/partners?create=1");
}
