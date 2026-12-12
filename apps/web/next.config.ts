import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@ikole/shared"],
  poweredByHeader: false,
  // Information and account pages are switched off for now: the front door is the game, played as a guest.
  async redirects() {
    return ["/dashboard", "/explore", "/how-it-works", "/sign-in", "/sign-up", "/forgot-password", "/verify-email", "/onboarding", "/settings", "/world"].map((source) => ({ source, destination: "/", permanent: false }));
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
