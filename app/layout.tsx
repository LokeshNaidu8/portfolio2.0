import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/app/providers";
import { BarbaContainer, TransitionProvider } from "@/components/transition/transition-provider";
import { SmoothScroll } from "@/components/ui/smooth-scroll";
import { MorphingGlassNavbar } from "@/components/nav/morphing-glass-navbar";
import { LokiBotProvider } from "@/components/chat/lokibot-provider";
import { Footer } from "@/components/sections/footer";
import { GeoBgCanvas } from "@/components/bg/geo-bg-canvas";
import { ThemeOverlayDock } from "@/components/bg/theme-overlay-dock";
import { CustomCursor } from "@/components/ui/custom-cursor";
import { StackStealthGuard } from "@/components/StackStealthGuard";
import { SITE } from "@/lib/site";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display-family",
});
const body = Manrope({ subsets: ["latin"], display: "swap", variable: "--font-body-family" });
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-mono-family" });

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://lokeshnaidu.in").replace(/\/+$/, "");
const OG_IMAGE_ALT =
  "Lokesh Naidu — Senior Python Developer & Software Architect Portfolio featuring 3D scenes and Tesseract client-side AI";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${SITE.name} — ${SITE.role}`,
  description: SITE.intro,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${SITE.name} — ${SITE.role}`,
    description: SITE.intro,
    url: SITE_URL,
    siteName: `${SITE.name} Portfolio`,
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: OG_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — ${SITE.role}`,
    description: SITE.intro,
    creator: "@Lokesh_WN",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: OG_IMAGE_ALT,
      },
    ],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      name: SITE.name,
      jobTitle: SITE.role,
      url: SITE_URL,
      image: `${SITE_URL}/og-image.png`,
      sameAs: SITE.socials.map((s) => s.href),
    },
    {
      "@type": "WebSite",
      name: `${SITE.name} Portfolio`,
      url: SITE_URL,
      description: SITE.intro,
    },
  ],
};

const noFlash = `
(function(){
  try {
    var studioMap = {
      'dark-obsidian': {'--ui-bg':'228 24% 4%','--ui-surface':'226 20% 8%','--ui-line':'224 16% 18%','--ui-ink':'210 20% 96%','--ui-muted':'220 12% 66%','--ui-accent':'190 88% 54%','--ui-accent-2':'34 92% 54%','--ui-accent-3':'318 78% 58%','--ui-accent-ink':'228 30% 6%','--ui-accent-text':'190 92% 66%'},
      'midnight-warm': {'--ui-bg':'24 22% 5%','--ui-surface':'24 18% 9%','--ui-line':'26 16% 19%','--ui-ink':'34 24% 95%','--ui-muted':'28 12% 66%','--ui-accent':'34 92% 56%','--ui-accent-2':'12 86% 58%','--ui-accent-3':'188 82% 52%','--ui-accent-ink':'24 28% 7%','--ui-accent-text':'36 94% 68%'},
      'cyber-slate': {'--ui-bg':'218 28% 7%','--ui-surface':'218 24% 11%','--ui-line':'216 20% 22%','--ui-ink':'210 26% 96%','--ui-muted':'215 14% 68%','--ui-accent':'198 92% 56%','--ui-accent-2':'252 86% 66%','--ui-accent-3':'158 80% 50%','--ui-accent-ink':'220 32% 8%','--ui-accent-text':'198 94% 68%'},
      'minimal-light': {'--ui-bg':'216 22% 98%','--ui-surface':'0 0% 100%','--ui-line':'216 16% 87%','--ui-ink':'222 28% 11%','--ui-muted':'220 12% 42%','--ui-accent':'222 86% 52%','--ui-accent-2':'24 90% 52%','--ui-accent-3':'160 76% 40%','--ui-accent-ink':'0 0% 100%','--ui-accent-text':'222 86% 42%'}
    };
    var studioId = localStorage.getItem('loki.portfolio.v2.studioTheme') || 'dark-obsidian';
    if (studioId !== 'none' && studioMap[studioId]) {
      var vars = studioMap[studioId];
      Object.keys(vars).forEach(function(k){
        document.documentElement.style.setProperty(k, vars[k]);
      });
      return;
    }
    var s = JSON.parse(localStorage.getItem('loki.portfolio.v2.palette') || 'null') || {hue:190, softness:88};
    var h = ((s.hue % 360) + 360) % 360;
    var h2 = (h + 202) % 360;
    var h3 = (h + 138) % 360;
    var sat = Math.min(95, Math.max(35, s.softness));
    var dark = !document.documentElement.classList.contains('light');
    var m = dark
      ? {'--ui-bg':[h2,16,6],'--ui-surface':[h2,15,10],'--ui-line':[h2,14,20],'--ui-ink':[h,12,96],'--ui-muted':[h2,10,68],'--ui-accent':[h,sat,58],'--ui-accent-2':[h2,Math.max(45,sat-4),60],'--ui-accent-3':[h3,Math.max(45,sat-6),56],'--ui-accent-ink':[h,24,98],'--ui-accent-text':[h,Math.max(65,sat),68]}
      : {'--ui-bg':[h,24,98],'--ui-surface':[0,0,100],'--ui-line':[h,16,87],'--ui-ink':[h2,22,11],'--ui-muted':[h2,11,41],'--ui-accent':[h,sat,51],'--ui-accent-2':[h2,Math.max(45,sat-4),50],'--ui-accent-3':[h3,Math.max(45,sat-8),43],'--ui-accent-ink':[0,0,100],'--ui-accent-text':[h,Math.max(65,sat),40]};
    Object.keys(m).forEach(function(k){
      var v = m[k];
      document.documentElement.style.setProperty(k, Math.round(v[0]) + ' ' + Math.round(v[1]) + '% ' + Math.round(v[2]) + '%');
    });
    document.documentElement.style.setProperty('--ui-hue', String(Math.round(h)));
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
          {/* Persistent full-viewport interactive geometric canvas — strictly outside Barba container */}
          <GeoBgCanvas />

          <LokiBotProvider>
            <TransitionProvider>
              <SmoothScroll />
              <MorphingGlassNavbar />

              <BarbaContainer>
                <main id="main" className="pt-20 sm:pt-24">
                  {children}
                </main>
                <Footer />
              </BarbaContainer>
            </TransitionProvider>
          </LokiBotProvider>

          {/* Persistent unobtrusive floating Theme & Overlay switcher */}
          <ThemeOverlayDock />

          {/* Global dual-layer GSAP glassmorphic custom cursor (fine-pointer desktop only) */}
          <CustomCursor />

          {/* Production-only fingerprint cleanup for third-party globals and DOM markers */}
          <StackStealthGuard />
        </Providers>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <script dangerouslySetInnerHTML={{ __html: noFlash }} />
      </body>
    </html>
  );
}
