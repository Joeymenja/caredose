import type { Metadata, Viewport } from "next";
import "@fontsource-variable/roboto-flex";
import "./globals.css";

export const metadata: Metadata = {
  title: "CareDose",
  description: "Medication records for behavioral health and group homes",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#3b6a55" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
