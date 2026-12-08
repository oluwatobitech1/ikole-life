import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@ikole/shared"],
  poweredByHeader: false,
  // Information pages are retired: the front door is the game.
  async redirects() {
    return ["/dashboard", "/explore", "/how-it-works"].map((source) => ({ source, destination: "/", permanent: false }));
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }];
  },
};
export default config;
