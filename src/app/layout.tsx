import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import "./globals.css";

export const metadata: Metadata = {
  title: "PulsePass — MedPass & PulseGuard",
  description:
    "Offline-first Medical Vault, Drug Safety Guard, Protected QR Clinic Pass, and PulseGuard Simulator.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0D5C63",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F6F8F7] text-[#0F292E] antialiased">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
