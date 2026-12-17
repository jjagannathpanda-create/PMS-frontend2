import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { StockEventsView } from "@/components/stock-events-view";

export const dynamic = "force-dynamic";

export default async function StockEventsPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <StockEventsView user={user} />;
}
