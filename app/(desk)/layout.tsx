import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DeskProvider } from "@/components/providers";
export default async function DeskLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  return <DeskProvider session={session}>{children}</DeskProvider>;
}
