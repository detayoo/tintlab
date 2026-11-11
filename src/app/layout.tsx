import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";

/** App typefaces (variable). Kept generic on purpose: "sans" for UI, "mono" for numbers and codes. */
const uiSans = localFont({
  src: "../fonts/sans.woff2",
  variable: "--font-ui-sans",
  weight: "100 900",
  display: "swap",
});

const uiMono = localFont({
  src: "../fonts/mono.ttf",
  variable: "--font-ui-mono",
  weight: "200 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tint Lab",
  description:
    "Tint Lab — a Figma-like lab for iterating on gradients, pulling gradients out of images, and exporting crisp wallpapers up to 6K.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#1e1e1e" },
    { media: "(prefers-color-scheme: light)", color: "#f2f2f2" },
  ],
};

/** Applies the saved (or system) theme before first paint to avoid a flash. */
const themeScript = `(function(){try{var t=(localStorage.getItem("tint-lab:theme")||localStorage.getItem("gradient-maker:theme"));if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}var d=document.documentElement;d.dataset.theme=t;d.classList.toggle("dark",t==="dark")}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="dark" className={`dark h-full ${uiSans.variable} ${uiMono.variable}`} suppressHydrationWarning>
      <body className="h-full">
        <Script id="theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        {children}
      </body>
    </html>
  );
}
