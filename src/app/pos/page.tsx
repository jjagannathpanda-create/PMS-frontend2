import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { PosView } from "@/components/pos-view";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <PosView user={user} />;
}
