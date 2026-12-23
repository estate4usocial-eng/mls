import { redirect } from "next/navigation";

/** Create now opens as a dialog on the keyword list. */
export default function NewKeywordSearchRedirect() {
  redirect("/studio/keywords?create=1");
}
