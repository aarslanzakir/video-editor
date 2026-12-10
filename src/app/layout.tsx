import type { Metadata, Viewport } from "next";
import "./globals.css";
import { fontVariables, FONT_FAMILIES } from "@/lib/fonts";
import StorageGate from "@/components/StorageGate";

export const metadata: Metadata = {
  title: "Reels Studio – Free AI Video Editor",
  description: "Self-hosted, subscription-free video & reels editor with Whisper captions, 3D titles and Full HD export.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#13131b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `window.__FONTS=${JSON.stringify(FONT_FAMILIES)};` }} />
      </head>
      <body>
        <StorageGate>{children}</StorageGate>
      </body>
    </html>
  );
}
