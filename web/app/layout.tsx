import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://entryio-web.apienvi.workers.dev"),
  title: "Entryio — Waitlists without the backend",
  description:
    "Entryio is a free, open-source waitlist API. Define fields, collect signups, read submissions. MIT-licensed.",
  openGraph: {
    title: "Entryio — Waitlists without the backend",
    description:
      "A free, open-source waitlist API. Define fields, collect signups, read submissions.",
    images: ["/banner.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Entryio — Waitlists without the backend",
    description:
      "A free, open-source waitlist API. Define fields, collect signups, read submissions.",
    images: ["/banner.png"],
  },
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
