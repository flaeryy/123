"use client";

import { APP_NAME } from "../server/src/brand";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import Home from "./page";
import { AppShellContext } from "./AppShellContext";

export default function PersistentAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/forgot-password" || pathname === "/reset-password") return <>{children}</>;
  return (
    <>
      <Suspense fallback={<div className="route-loading">Učitavanje aplikacije {APP_NAME}</div>}>
        <AppShellContext.Provider value={true}>
          <Home />
        </AppShellContext.Provider>
      </Suspense>
      <AppShellContext.Provider value={false}>
        {children}
      </AppShellContext.Provider>
    </>
  );
}
