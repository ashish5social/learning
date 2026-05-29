/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow serving artifacts (screenshots, videos, logs) from data/runs
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
