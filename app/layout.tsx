import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BABA'S CYBER CAFE | QR Printing",
  description: "Secure QR-based document printing for customers and print shops.",
  applicationName: "BABA'S QR Print System",
  robots: { index: false, follow: false }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#08152b"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a className="brand" href="/" aria-label="BABA'S CYBER CAFE home">
            <span className="brand-mark">BC</span>
            <span><strong>BABA'S CYBER CAFE</strong><small>QR PRINTING PORTAL</small></span>
          </a>
          <nav aria-label="Main navigation">
            <a href="/shop">Shop login</a>
            <a href="/track">Track job</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-footer">Secure document printing · Your files are private and automatically removed under the shop's retention policy.</footer>
      </body>
    </html>
  );
}