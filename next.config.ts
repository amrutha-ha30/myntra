import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["@prisma/client", "pg", "@prisma/adapter-pg"],
  poweredByHeader: false,
};

export default nextConfig;
