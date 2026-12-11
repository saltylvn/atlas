import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { DemoBanner } from "@/components/client/DemoBanner";
import { publicDemo } from "@/lib/env";

// Fonts live in the repo (app/fonts, SIL OFL; see LICENSES.txt) and are served from this
// origin (CSP font-src 'self'). Bundling them means a build never depends on reaching
// Google Fonts, which had failed builds intermittently.
const inter = localFont({ src: "./fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const manrope = localFont({ src: "./fonts/manrope-latin.woff2", weight: "500 700", variable: "--font-manrope", display: "swap" });
const sourceCode = localFont({ src: "./fonts/source-code-pro-latin.woff2", weight: "400 500", variable: "--font-source-code", display: "swap" });

// Google Search Console's ownership tag for this site (Google's OAuth consent screen needs the
// home page to be yours). Public by design; only a plain token is accepted. Set it in Vercel and redeploy.
const googleVerification = /^[A-Za-z0-9_-]{20,100}$/.test(process.env.GOOGLE_SITE_VERIFICATION ?? "") ? process.env.GOOGLE_SITE_VERIFICATION : undefined;

export const metadata: Metadata = {
  title: { default: "Atlas", template: "%s · Atlas" },
  description: "Your personal chief of staff: the brief, the plan, your people, your job search.",
  applicationName: "Atlas",
  appleWebApp: { capable: true, title: "Atlas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfc" },
    { media: "(prefers-color-scheme: dark)", color: "#141414" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${manrope.variable} ${sourceCode.variable}`}>
      <body className={publicDemo() ? "public-demo" : undefined}>
        {publicDemo() && <DemoBanner />}
        {children}
      </body>
    </html>
  );
}
