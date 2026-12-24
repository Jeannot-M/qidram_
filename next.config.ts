import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Les formulaires d'essai du studio envoient deux photos d'un coup.
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  // Les polices du livre PDF sont lues sur le disque par le moteur.
  outputFileTracingIncludes: {
    "/api/engine/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
    "/api/livre/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
    "/api/orders/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
    "/api/flexpay/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
    "/admin/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
    "/suivi/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
    "/api/studio/**": ["./lib/book/fonts/**", "./lib/book/skills/**", "./lib/wedding/*.md"],
  },
};

export default nextConfig;
