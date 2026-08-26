import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/app/providers";
import { SmoothScroll } from "@/components/ui/smooth-scroll";
import { CustomCursor } from "@/components/ui/custom-cursor";
import { TransitionProvider } from "@/components/transition/transition-provider";
import { Navbar } from "@/components/nav/navbar";
import { Footer } from "@/components/sections/footer";
import { SITE } from "@/lib/site";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display-family",
});
const body = Manrope({ subsets: ["latin"], display: "swap", variable: "--font-body-family" });
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-mono-family" });

export const metadata: Metadata = {
  title: `${SITE.name} — ${SITE.role}`,
  description: SITE.intro,
  openGraph: {
    title: `${SITE.name} — ${SITE.role}`,
    description: SITE.intro,
    type: "website",
  },
};

/**
 * Applies the stored palette before first paint. Duplicates the maths in
 * lib/palette.ts on purpose — an import here would land after hydration and you
 * would see the default theme flash first.
 */
const noFlash = `
(function(){
  try {
    var s = JSON.parse(localStorage.getItem('portfolio.palette') || 'null') || {hue:232, softness:22};
    var h = ((s.hue % 360) + 360) % 360;
    var sat = Math.min(45, Math.max(6, s.softness));
    var dark = document.documentElement.classList.contains('dark');
    var m = dark
      ? {'--bg':[sat*0.22,8],'--surface':[sat*0.2,12],'--line':[sat*0.16,21],'--ink':[sat*0.18,94],'--muted':[sat*0.14,62],'--accent':[sat*0.78,74],'--accent-ink':[sat*0.8,11],'--accent-text':[sat*0.55,78]}
      : {'--bg':[sat*0.26,96],'--surface':[sat*0.34,99],'--line':[sat*0.24,87],'--ink':[sat*0.3,12],'--muted':[sat*0.16,43],'--accent':[sat,72],'--accent-ink':[sat*0.6,22],'--accent-text':[sat*0.8,38]};
    Object.keys(m).forEach(function(k){
      document.documentElement.style.setProperty(k, h + ' ' + Math.round(m[k][0]) + '% ' + m[k][1] + '%');
    });
    document.documentElement.style.setProperty('--h', String(h));
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh font-sans antialiased">
        <Providers>
          <SmoothScroll />
          <CustomCursor />
          <TransitionProvider>
            <Navbar />
            <main id="main">{children}</main>
            <Footer />
          </TransitionProvider>
        </Providers>
        <script dangerouslySetInnerHTML={{ __html: noFlash }} />
      </body>
    </html>
  );
}
