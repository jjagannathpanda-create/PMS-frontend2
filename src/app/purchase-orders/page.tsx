import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { PurchaseOrdersView } from "@/components/purchase-orders-view";

export const dynamic = "force-dynamic";

export default async function PurchaseOrdersPage({
  searchParams,
}: {
  searchParams?: Promise<{ pr_id?: string }> | { pr_id?: string };
}) {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const initialPrId = resolvedParams?.pr_id ? Number(resolvedParams.pr_id) : null;

  return (
    <PurchaseOrdersView
      user={user}
      initialPrId={
        initialPrId && Number.isInteger(initialPrId) && initialPrId > 0
          ? initialPrId
          : null
      }
    />
  );
}
