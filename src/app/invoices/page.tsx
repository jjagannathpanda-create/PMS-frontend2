import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { InvoicesView } from "@/components/invoices-view";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  return <InvoicesView user={user} />;
}
