import { redirect } from "next/navigation";

/** /studio/pins opens the first homepage rail. */
export default function PinsIndexPage() {
  redirect("/studio/featured");
}
