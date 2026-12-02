import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: "^reports\\.medjuralifecare\\.com$" }],
          destination: "/admin",
        },
      ],
    };
  },
};

export default nextConfig;
