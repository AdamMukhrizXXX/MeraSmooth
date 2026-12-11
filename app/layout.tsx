import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "MeraSmooth Camera Plus",
  description:
    "Kamera web dengan zum lancar sehingga 10x, mod pencahayaan Auto/Off/On dan editor gambar dalam browser.",
  manifest: "/manifest.webmanifest",
  applicationName: "MeraSmooth Camera Plus",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Camera Plus" },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/icon.svg" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0c1218",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body className="min-h-dvh antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
