import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-api";
import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getServerUser();
  if (user) {
    redirect("/");
  }

  const appName = process.env.NEXT_PUBLIC_APP_NAME || "PharmaCore MS";
  return <LoginForm appName={appName} />;
}
