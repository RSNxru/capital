import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Tailwind v4 needs a processor. Without this rule Turbopack handled
    // globals.css as plain CSS and warned "Unknown at rule: @theme" (and no
    // utilities were generated). @tailwindcss/turbopack is the v4 loader.
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
