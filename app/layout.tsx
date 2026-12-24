import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import "./fit.css";
export const metadata: Metadata = {
  title: "NOVYA · Front Desk",
  description:
    "Your reception workspace: appointments, customers and shared shift work.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Suspense
          fallback={<div className="loading">Loading secure workspace…</div>}
        >
          {children}
        </Suspense>
      </body>
    </html>
  );
}
