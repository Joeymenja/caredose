import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CareDose eMAR",
  description: "Medication administration records for assisted living and memory care",
};

export const viewport: Viewport = { themeColor: "#0e8a71" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
