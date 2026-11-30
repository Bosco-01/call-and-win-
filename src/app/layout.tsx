import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Unbounded } from "next/font/google";
import "./lh.css";
import "./globals.css";

const display = Unbounded({ subsets: ["latin"], weight: ["600", "800", "900"], variable: "--font-display", display: "swap" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Call & Win — every call could be the one", template: "%s · Call & Win" },
  description: "Dial, pick your lucky numbers on the keypad and win cash up to ₦100,000, airtime or data. No app, no data, any network. 18+.",
};

export const viewport: Viewport = { themeColor: "#160a24", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
