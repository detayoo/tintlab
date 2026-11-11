import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/** Intern — the app's typeface (variable: opsz + wght). */
const intern = localFont({
  src: "../fonts/Intern-Variable.woff2",
  variable: "--font-intern",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gradient Maker",
  description:
    "A Figma-like workspace for iterating on horizon, repeating and free-form gradients — and pulling gradients out of any image you paste.",
};

export const viewport: Viewport = {
  themeColor: "#1e1e1e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark h-full ${intern.variable}`}>
      <body className="h-full">{children}</body>
    </html>
  );
}
