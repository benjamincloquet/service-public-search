import type { ReactNode } from "react";
import { Shippori_Mincho, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";

export const metadata = { title: "Recherche Service-Public" };

const body = Zen_Kaku_Gothic_New({
  weight: ["300", "400", "500"],
  variable: "--font-body",
  display: "swap",
});
const title = Shippori_Mincho({
  weight: ["400"],
  variable: "--font-title",
  display: "swap",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${body.variable} ${title.variable}`}>
      <body>{children}</body>
    </html>
  );
}
