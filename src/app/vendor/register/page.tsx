import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";

export default async function VendorRegisterPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/account/vendor-access");
  redirect("/login?callbackUrl=%2Faccount%2Fvendor-access");
}
