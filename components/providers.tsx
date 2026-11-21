"use client";
import { SessionProvider } from "next-auth/react";
import type { Session } from "next-auth";
export function DeskProvider({
  session,
  children,
}: {
  session: Session;
  children: React.ReactNode;
}) {
  return (
    <SessionProvider
      session={session}
      refetchInterval={60}
      refetchOnWindowFocus
    >
      {children}
    </SessionProvider>
  );
}
