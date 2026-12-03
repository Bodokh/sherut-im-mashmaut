import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/og": ["./assets/og/artwork/*.jpg", "./assets/og/*.ttf", "./public/images/logo-mark.png"],
  },
  experimental: {
    globalNotFound: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 2560, 3840],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/staff/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/staff/offline",
        headers: [
          { key: "X-Mentoring-Shell", value: "anonymous-v1" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/staff-sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
      {
        source: "/media/home-film/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/flyers/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/", destination: "/he" },
      { source: "/newsletter/:action(confirm|preferences|unsubscribe)", destination: "/newsletter/he/:action" },
      { source: "/en/newsletter/:action(confirm|preferences|unsubscribe)", destination: "/newsletter/en/:action" },
      { source: "/about", destination: "/he/about" },
      { source: "/lectures", destination: "/he/lectures" },
      { source: "/guidance", destination: "/he/guidance" },
      { source: "/team", destination: "/he/team" },
      { source: "/get-involved", destination: "/he/get-involved" },
      { source: "/videos", destination: "/he/videos" },
      { source: "/gallery", destination: "/he/gallery" },
      { source: "/faq", destination: "/he/faq" },
      { source: "/contact", destination: "/he/contact" },
      { source: "/terms", destination: "/he/terms" },
      { source: "/privacy", destination: "/he/privacy" },
      { source: "/accessibility", destination: "/he/accessibility" },
    ];
  },
};

export default nextConfig;
