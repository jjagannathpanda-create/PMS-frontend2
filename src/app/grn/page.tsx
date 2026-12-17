import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { GrnView } from "@/components/grn-view";

export const dynamic = "force-dynamic";

export default async function GrnPage({
  searchParams,
}: {
  searchParams?: Promise<{ po_id?: string }> | { po_id?: string };
}) {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const initialPoId = resolvedParams?.po_id ? Number(resolvedParams.po_id) : null;

  return (
    <GrnView
      user={user}
      initialPoId={
        initialPoId && Number.isInteger(initialPoId) && initialPoId > 0
          ? initialPoId
          : null
      }
    />
  );
}
