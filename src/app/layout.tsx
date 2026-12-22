import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WhatsApp AI Ordering Agent — MVP",
  description: "WhatsApp AI Ordering & Sales Agent MVP Launchpad",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0B0F14] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
