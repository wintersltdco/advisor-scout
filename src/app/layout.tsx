import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Advisor Scout — Alt Investment Prospecting",
  description: "AI-powered financial advisor prospecting for alternative investments",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
