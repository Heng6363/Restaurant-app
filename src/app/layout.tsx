import type { Metadata, Viewport } from "next";
import { Kantumruy_Pro } from "next/font/google";
import "./globals.css";

const kantumruy = Kantumruy_Pro({
  subsets: ["khmer", "latin"],
  variable: "--font-kantumruy",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "គ្រប់គ្រងហាង", template: "%s · គ្រប់គ្រងហាង" },
  description: "គ្រប់គ្រងការបញ្ជាទិញ ស្តុក និងទប់ស្កាត់ការបំប៉ោងវិក្កយបត្រ",
  applicationName: "គ្រប់គ្រងហាង",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "គ្រប់គ្រងហាង" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#186250",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="km" className={kantumruy.variable}>
      <body className="min-h-dvh bg-stone-100 font-sans text-stone-900 antialiased">{children}</body>
    </html>
  );
}
