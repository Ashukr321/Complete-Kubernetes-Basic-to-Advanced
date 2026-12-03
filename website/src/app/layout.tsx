import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_Devanagari } from "next/font/google";
import Script from "next/script";
import SwRegister from "@/components/SwRegister";
import { SITE } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    "Kubernetes", "K8s", "Kubernetes architecture", "kubectl", "Pods", "Deployments", "Services",
    "Persistent Volumes", "Kubernetes networking", "AWS EKS", "DevOps", "Kubernetes interview questions",
    "Kubernetes in Hindi", "Kubernetes Hinglish",
  ],
  openGraph: { type: "website", siteName: SITE.name, title: SITE.name, description: SITE.description, url: "/" },
  twitter: { card: "summary", title: SITE.name, description: SITE.description },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: SITE.shortName },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

// Runs before paint: theme (dark by default) and the reading language.
const PREPAINT = `try{var d=document.documentElement;d.classList.toggle('dark',localStorage.getItem('theme')!=='light');var l=localStorage.getItem('lang');if(l==='en'||l==='hinglish'||l==='hi')d.dataset.lang=l}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-lang="en"
      suppressHydrationWarning
      className={`dark ${geistSans.variable} ${geistMono.variable} ${devanagari.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <Script id="prepaint" strategy="beforeInteractive">
          {PREPAINT}
        </Script>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
