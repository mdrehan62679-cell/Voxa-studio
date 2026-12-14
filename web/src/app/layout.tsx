import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: {
    default: "Voxa — Free AI Voice Studio & Dubbing",
    template: "%s · Voxa",
  },
  description:
    "Voxa turns text into studio-quality speech. 60+ neural voices, 30+ languages, instant voice cloning, speech-to-speech, and a developer API with no rate limits — free forever, no credit card.",
  keywords: ["text to speech", "AI voice", "voice cloning", "TTS API", "free TTS", "speech synthesis", "voice changer"],
  openGraph: {
    title: "Voxa — Every Voice. Zero Limits.",
    description: "The free AI voice platform: studio TTS, instant cloning, speech-to-speech and an unlimited free API.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body className="bg-void font-sans text-cream antialiased">{children}</body>
    </html>
  );
}
