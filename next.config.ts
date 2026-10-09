import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Temporary (307) during the NFL season. MLB rankings live at /mlb.
      // To make MLB the landing page again, change the destination to '/mlb'.
      { source: '/', destination: '/nfl', permanent: false },
    ];
  },
};

export default nextConfig;
