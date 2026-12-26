import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Les pages `page.dev.tsx` (aperçus de développement) n'existent que sous `next dev`.
  pageExtensions: [...(process.env.NODE_ENV === "development" ? ["dev.tsx"] : []), "tsx", "ts"],
  transpilePackages: ["@om/db", "@om/match-model"],
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
};

export default nextConfig;
