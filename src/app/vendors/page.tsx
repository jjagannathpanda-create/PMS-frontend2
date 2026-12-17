import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { VendorsView } from "@/components/vendors-view";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "admin") {
    redirect("/");
  }

  return <VendorsView user={user} />;
}
