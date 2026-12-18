import type { Metadata } from "next"
import { Geist_Mono, Raleway } from "next/font/google"
import Script from "next/script"

import "./globals.css"
import { Toaster } from "@/components/ui/toast"
import { ThemeProvider } from "@/components/theme-provider"
import { cn } from "@/lib/utils";

const ralewayHeading = Raleway({subsets:['latin'],variable:'--font-heading'});

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

// Private onboarding app: nothing indexable by default; /login opts back in.
export const metadata: Metadata = {
  title: { default: "Alcovia — Student onboarding", template: "%s · Alcovia" },
  description:
    "Alcovia onboarding for students and parents: complete a short form, log in with a code, and get started.",
  robots: { index: false, follow: false },
  verification: process.env.GSC_VERIFICATION ? { google: process.env.GSC_VERIFICATION } : undefined,
  openGraph: {
    title: "Alcovia — Student onboarding",
    description:
      "Alcovia onboarding for students and parents: complete a short form, log in with a code, and get started.",
    type: "website",
  },
}

const GA_ID = process.env.NEXT_PUBLIC_GA_ID
const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", ralewayHeading.variable)}
    >
      <body>
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
        {GA_ID && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}')`}
            </Script>
          </>
        )}
        {ADSENSE_CLIENT && (
          <Script
            id="adsbygoogle"
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        )}
      </body>
    </html>
  )
}
