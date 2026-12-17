import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { UsersView } from "@/components/users-view";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "admin") {
    redirect("/");
  }

  return <UsersView user={user} />;
}
