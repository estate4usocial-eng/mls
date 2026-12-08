import { ScrollTopOnMount } from "@/components/layout/ScrollTopOnMount";
import { PageSkeleton } from "@/components/ui/States";

export default function PropertyLoading() {
  return (
    <>
      <ScrollTopOnMount />
      <PageSkeleton variant="detail" label="Loading listing" />
    </>
  );
}
