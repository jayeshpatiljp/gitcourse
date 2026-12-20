import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "World's Smarter Countries | The Global Knowledge Challenge",
  description: "Take a five-question knowledge challenge across geography, science, history, mathematics, technology and nature. Curiosity has no borders.",
  openGraph: {
    title: "World's Smarter Countries",
    description: "One world. Infinite curiosity. Take the global knowledge challenge.",
    type: "website"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
