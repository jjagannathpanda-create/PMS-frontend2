import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { ReportsView } from "@/components/reports-view";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "admin") {
    redirect("/");
  }

  return <ReportsView user={user} />;
}
