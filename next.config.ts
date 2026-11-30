import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel builds its own output; "standalone" is for the Docker image (Coolify).
  output: process.env.VERCEL ? undefined : "standalone",
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
  poweredByHeader: false,
};

export default nextConfig;
