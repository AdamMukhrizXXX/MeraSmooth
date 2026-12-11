export const metadata = {
  title: "MeraSmooth Camera Plus",
  description: "Kamera web dengan zum lancar dan editor gambar",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body>{children}</body>
    </html>
  );
}
