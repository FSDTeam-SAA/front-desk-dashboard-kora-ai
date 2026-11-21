import { DeskApp } from "@/components/desk-app";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const path = (await params).path || [];
  if (
    path.length > 3 ||
    (path[0] &&
      ![
        "workflows",
        "calendar",
        "customers",
        "inbox",
        "email",
        "tasks",
        "office",
        "documents",
        "invoices",
        "expenses",
        "kora",
        "settings",
      ].includes(path[0])) ||
    (path[2] && path[2] !== "edit")
  )
    notFound();
  return <DeskApp path={path} />;
}
