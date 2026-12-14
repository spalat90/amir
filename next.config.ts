import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Mercado Libre serves listing pictures from http2.mlstatic.com (and older *.mlstatic.com hosts).
    remotePatterns: [{ protocol: "https", hostname: "**.mlstatic.com" }],
  },
  // The panel (dashboard) comes in a later change; until then the inventory is home.
  async redirects() {
    return [{ source: "/", destination: "/inventario", permanent: false }];
  },
};

export default nextConfig;
