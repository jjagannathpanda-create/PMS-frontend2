import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { RequisitionsView } from "@/components/requisitions-view";

export const dynamic = "force-dynamic";

export default async function RequisitionsPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <RequisitionsView user={user} />;
}
