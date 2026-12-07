import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "EVO Brain",
  description: "Private EVO knowledge atlas",
  manifest: "/evo-brain.webmanifest?v=154",
  icons: {
    icon: "/evo-brain.ico?v=154",
    apple: [{ url: "/evo-brain-icon.png?v=154", sizes: "180x180" }],
  },
};

export default function EvoBrainLayout({ children }: { children: ReactNode }) {
  return children;
}
