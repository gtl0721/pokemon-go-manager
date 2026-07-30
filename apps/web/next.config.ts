import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname, "../.."),
  },

  images: {
    remotePatterns: [
      {
        hostname: "127.0.0.1",
        pathname: "/storage/v1/object/sign/**",
        port: "54321",
        protocol: "http",
      },
      {
        hostname: "localhost",
        pathname: "/storage/v1/object/sign/**",
        port: "54321",
        protocol: "http",
      },
      {
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/sign/**",
        protocol: "https",
      },
    ],
  },
};

export default nextConfig;