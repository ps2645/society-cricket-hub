import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";

export const metadata: Metadata = {
  title: "Society Cricket Hub • Collection, Auction & Live Scoring",
  description:
    "Complete society cricket tournament platform: flat-by-flat collection, online vs cash tally, task optimization, manual gavel auction, and CricHeroes-style live scoring.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
