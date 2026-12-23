import { redirect } from "next/navigation";

/** News is no longer added by hand; old links land on the list. */
export default function NewNewsRedirect() {
  redirect("/studio/news");
}
