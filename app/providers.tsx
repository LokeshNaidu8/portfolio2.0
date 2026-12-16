"use client";

import { HeroUIProvider } from "@heroui/react";
import { ThemeProvider } from "next-themes";
import { useRouter } from "next/navigation";
import { PaletteProvider } from "@/components/theme/theme-context";
import { StyleProtectionProvider } from "@/components/StyleProtectionProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  return (
    // HeroUI needs the router for its own Link-ish components.
    <HeroUIProvider navigate={router.push}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
        <StyleProtectionProvider>
          <PaletteProvider>{children}</PaletteProvider>
        </StyleProtectionProvider>
      </ThemeProvider>
    </HeroUIProvider>
  );
}
