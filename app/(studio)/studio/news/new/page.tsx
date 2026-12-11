import { redirect } from "next/navigation";

/** Create opens as a dialog on the News list. */
export default function NewNewsRedirect() {
  redirect("/studio/news?create=1");
}
