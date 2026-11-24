import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Recherche Service-Public" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
