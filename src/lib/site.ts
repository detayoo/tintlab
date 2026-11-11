/** Site identity used for SEO metadata, structured data, robots and sitemap. */

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  // Vercel exposes the production domain at build time.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3217";
}

export const site = {
  name: "Tint Lab",
  url: resolveSiteUrl(),
  title: "Tint Lab — gradient lab by Tayo Adedigba",
  description:
    "Tint Lab is a Figma-like lab for gradients by Tayo Adedigba: iterate on linear, radial, mesh and frosted gradients, pull a gradient out of any image, and export crisp wallpapers up to 6K, including MacBook Pro 16″.",
  keywords: [
    "Tint Lab",
    "gradient generator",
    "gradient maker",
    "mesh gradient",
    "frosted gradient",
    "image to gradient",
    "extract gradient from image",
    "gradient wallpaper",
    "4K wallpaper generator",
    "MacBook wallpaper",
    "CSS gradient",
    "design tool",
    "Tayo Adedigba",
    "Adedigba",
  ],
  author: {
    name: "Tayo Adedigba",
    jobTitle: "Frontend & Design Engineer",
    url: "https://adedigba.online",
    sameAs: ["https://adedigba.online", "https://github.com/detayoo", "https://www.linkedin.com/in/tayo-adedigba"],
  },
} as const;

/** schema.org structured data: the app, credited to its author. */
export const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: site.name,
  url: site.url,
  description: site.description,
  applicationCategory: "DesignApplication",
  operatingSystem: "Web browser (desktop)",
  image: `${site.url}/opengraph-image.jpg`,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: {
    "@type": "Person",
    name: site.author.name,
    jobTitle: site.author.jobTitle,
    url: site.author.url,
    sameAs: site.author.sameAs,
  },
  creator: { "@type": "Person", name: site.author.name, url: site.author.url },
};
