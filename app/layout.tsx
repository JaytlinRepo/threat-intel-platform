import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/components/auth/auth-provider";
import { LocaleProvider } from "@/components/i18n/locale-provider";
import { SiteAtmosphere } from "@/components/shell/site-atmosphere";
import { ThemeProvider } from "@/components/shell/theme-provider";
import { BRAND_NAME } from "@/lib/brand";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: BRAND_NAME,
    template: `%s · ${BRAND_NAME}`,
  },
  description:
    "Evidence-first threat intelligence — closed-loop disposition, per-tenant isolation, verdict transparency.",
  applicationName: BRAND_NAME,
  icons: {
    icon: [{ url: "/brand/globe-mark.png", type: "image/png" }],
    apple: [{ url: "/apple-icon.png", type: "image/png" }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} light`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="relative min-h-screen bg-background antialiased">
        <SiteAtmosphere />
        <div className="relative z-10">
          <AuthProvider>
            <LocaleProvider>
              <ThemeProvider>
                <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
              </ThemeProvider>
            </LocaleProvider>
          </AuthProvider>
        </div>
      </body>
    </html>
  );
}
