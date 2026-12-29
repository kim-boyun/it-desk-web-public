import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  async rewrites() {
    const backendBaseUrl = (process.env.BACKEND_API_BASE_URL ?? "").replace(/\/$/, "");
    if (!backendBaseUrl) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${backendBaseUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
