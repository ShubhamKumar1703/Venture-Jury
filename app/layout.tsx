import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Venture Jury",
  description: "An evidence-grounded AI investment committee.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
