import type { Metadata } from "next";
import { PageMotion } from "@/components/ui/kinetic-text";
import { ConnectHub } from "@/components/sections/connect-hub";

export const metadata: Metadata = {
  title: "Connect Me — Lokesh Naidu",
  description:
    "Connect with Lokesh Naidu across LinkedIn, GitHub, WhatsApp, Telegram, X, Instagram, Facebook, and Arratai — or send a direct message.",
};

export default function ContactPage() {
  return (
    <PageMotion>
      <ConnectHub />
    </PageMotion>
  );
}
