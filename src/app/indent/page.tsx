import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { WarehouseView } from "@/components/warehouse-view";

export const dynamic = "force-dynamic";

export default async function IndentPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <WarehouseView user={user} />;
}
