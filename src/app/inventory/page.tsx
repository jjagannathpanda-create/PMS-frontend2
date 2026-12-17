import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { InventoryView } from "@/components/inventory-view";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <InventoryView user={user} />;
}
