import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Worlds Smartest Countries | Global Knowledge Arena",
  description: "Play quick general-knowledge challenges and help your country climb the global leaderboard."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}