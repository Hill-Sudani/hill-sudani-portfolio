import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { siteUrl } from "./site-url";

const title = "Hill Sudani | Software Engineer, ML & Quant Research";
const description =
  "Four projects, one line of work: from a hand-derived gradient to a circuit inside a pretrained model. ML systems, quantitative research, and performance engineering.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  // Tells crawlers which origin is authoritative, so preview deployments
  // and any future custom domain cannot compete with it in the index.
  alternates: { canonical: "/" },
  icons: {
    icon: [{ url: "/icon.svg?v=3", type: "image/svg+xml", sizes: "any" }],
    shortcut: "/icon.svg?v=3",
  },
  openGraph: {
    title,
    description,
    type: "website",
    url: siteUrl,
    images: [
      {
        url: `${siteUrl}/og.png`,
        width: 1200,
        height: 630,
        alt: "Hill Sudani, software engineering, ML systems, and quant research portfolio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [`${siteUrl}/og.png`],
  },
};

/**
 * Structured data, so a search for the name resolves to one person with one
 * school and these profiles, rather than to whichever page a crawler guesses.
 * Only facts the page itself states — nothing here is for search engines alone.
 */
const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Hill Sudani",
  url: siteUrl,
  image: `${siteUrl}/og.png`,
  email: "mailto:hsudani@asu.edu",
  jobTitle: "Computer Science student",
  description,
  alumniOf: {
    "@type": "CollegeOrUniversity",
    name: "Arizona State University",
  },
  knowsAbout: [
    "Machine learning systems",
    "Mechanistic interpretability",
    "Quantitative research",
    "GPU performance engineering",
  ],
  sameAs: [
    "https://github.com/Hill-Sudani",
    "https://www.linkedin.com/in/hill-sudani-07614038a/",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      data-theme="dark"
      lang="en"
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <script
          // JSON.stringify output contains no "</script>" from these literals.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
          type="application/ld+json"
        />
        {/* Without JavaScript nothing can lift the load overlay. */}
        <noscript>
          <style>{".overture{display:none}"}</style>
        </noscript>
        {children}
        {/* Cookieless page views. Opt-in: /_vercel/insights/script.js only
            exists once Web Analytics is enabled in the Vercel dashboard, and
            until then every visit logged a 404 to the console — which also
            cost the site its Lighthouse best-practices score. Turn it on
            there, then set NEXT_PUBLIC_ANALYTICS=on for the project. */}
        {process.env.NEXT_PUBLIC_ANALYTICS === "on" && <Analytics />}
      </body>
    </html>
  );
}
