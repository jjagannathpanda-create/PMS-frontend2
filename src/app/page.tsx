import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { DashboardView } from "@/components/dashboard-view";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <DashboardView user={user} />;
}
