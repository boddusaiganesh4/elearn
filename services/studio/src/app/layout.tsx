import type { Metadata } from "next";
import "@fontsource/noto-sans/latin-400.css";
import "@fontsource/noto-sans/latin-600.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-600.css";
import "../../../../design/tokens.css";
import "./globals.css";
import "./pipeline.css";
import "./auth.css";
import "./dashboard.css";
import "./frame.css";
import "./parts.css";
import { BRAND } from "@/lib/brand";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: `${BRAND.name} studio`,
  description: BRAND.tagline,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell brand={BRAND}>{children}</Shell>
      </body>
    </html>
  );
}
