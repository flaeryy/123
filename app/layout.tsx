
import { APP_NAME } from "../server/src/brand";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import PersistentAppShell from "./PersistentAppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: `${APP_NAME} | Igraj s ekipom`,
  applicationName: APP_NAME,
  description: `${APP_NAME} Zaigraj belot online s prijateljima.`,
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="hr">
      <body>
        <Suspense fallback={<div className="route-loading">Učitavanje aplikacije {APP_NAME}</div>}>
          <PersistentAppShell>{children}</PersistentAppShell>
        </Suspense>
      </body>
    </html>
  );
}
