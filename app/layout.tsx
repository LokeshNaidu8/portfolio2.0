import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/app/providers";
import { BarbaContainer, TransitionProvider } from "@/components/transition/transition-provider";
import { SmoothScroll } from "@/components/ui/smooth-scroll";
import { MorphingGlassNavbar } from "@/components/nav/morphing-glass-navbar";
import { Footer } from "@/components/sections/footer";
import { GeoBgCanvas } from "@/components/bg/geo-bg-canvas";
import { ThemeOverlayDock } from "@/components/bg/theme-overlay-dock";
import { CustomCursor } from "@/components/ui/custom-cursor";
import { StackShield } from "@/components/ui/stack-shield";
import { buildBootstrapShieldScript } from "@/lib/stack-shield";
import { SITE } from "@/lib/site";

const stackShieldBootstrap = buildBootstrapShieldScript();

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

const noFlash = `
(function(){
  try {
    var studioMap = {
      'dark-obsidian': {'--bg':'228 24% 4%','--surface':'226 20% 8%','--line':'224 16% 18%','--ink':'210 20% 96%','--muted':'220 12% 66%','--accent':'190 88% 54%','--accent-2':'34 92% 54%','--accent-3':'318 78% 58%','--accent-ink':'228 30% 6%','--accent-text':'190 92% 66%'},
      'midnight-warm': {'--bg':'24 22% 5%','--surface':'24 18% 9%','--line':'26 16% 19%','--ink':'34 24% 95%','--muted':'28 12% 66%','--accent':'34 92% 56%','--accent-2':'12 86% 58%','--accent-3':'188 82% 52%','--accent-ink':'24 28% 7%','--accent-text':'36 94% 68%'},
      'cyber-slate': {'--bg':'218 28% 7%','--surface':'218 24% 11%','--line':'216 20% 22%','--ink':'210 26% 96%','--muted':'215 14% 68%','--accent':'198 92% 56%','--accent-2':'252 86% 66%','--accent-3':'158 80% 50%','--accent-ink':'220 32% 8%','--accent-text':'198 94% 68%'},
      'minimal-light': {'--bg':'216 22% 98%','--surface':'0 0% 100%','--line':'216 16% 87%','--ink':'222 28% 11%','--muted':'220 12% 42%','--accent':'222 86% 52%','--accent-2':'24 90% 52%','--accent-3':'160 76% 40%','--accent-ink':'0 0% 100%','--accent-text':'222 86% 42%'}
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
      ? {'--bg':[h2,16,6],'--surface':[h2,15,10],'--line':[h2,14,20],'--ink':[h,12,96],'--muted':[h2,10,68],'--accent':[h,sat,58],'--accent-2':[h2,Math.max(45,sat-4),60],'--accent-3':[h3,Math.max(45,sat-6),56],'--accent-ink':[h,24,98],'--accent-text':[h,Math.max(65,sat),68]}
      : {'--bg':[h,24,98],'--surface':[0,0,100],'--line':[h,16,87],'--ink':[h2,22,11],'--muted':[h2,11,41],'--accent':[h,sat,51],'--accent-2':[h2,Math.max(45,sat-4),50],'--accent-3':[h3,Math.max(45,sat-8),43],'--accent-ink':[0,0,100],'--accent-text':[h,Math.max(65,sat),40]};
    Object.keys(m).forEach(function(k){
      var v = m[k];
      document.documentElement.style.setProperty(k, Math.round(v[0]) + ' ' + Math.round(v[1]) + '% ' + Math.round(v[2]) + '%');
    });
    document.documentElement.style.setProperty('--h', String(Math.round(h)));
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

          {/* Persistent unobtrusive floating Theme & Overlay switcher */}
          <ThemeOverlayDock />

          {/* Global dual-layer GSAP glassmorphic custom cursor (fine-pointer desktop only) */}
          <CustomCursor />

          {/* Scrubs passive framework meta tags and read-only library telemetry globals */}
          <StackShield />
        </Providers>
        <script dangerouslySetInnerHTML={{ __html: noFlash + stackShieldBootstrap }} />
      </body>
    </html>
  );
}
