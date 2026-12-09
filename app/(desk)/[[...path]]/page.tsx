import { Suspense } from "react";
import { DeskApp } from "@/components/desk-app";
import { notFound } from "next/navigation";
type Params = Promise<{ path?: string[] }>;
// The URL is read inside Suspense so the shared App Shell stays URL-independent (instant navigation).
async function Desk({ params }: { params: Params }) {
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
export default function Page({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <div className="loading">
          <p>Loading your reception workspace…</p>
        </div>
      }
    >
      <Desk params={params} />
    </Suspense>
  );
}
