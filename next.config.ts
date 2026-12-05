import type { NextConfig } from "next";

// Every page reads the database or a cookie on each request, so nothing is prerendered.
const nextConfig: NextConfig = {
  // The development badge covers the bottom buttons on a phone.
  devIndicators: false,
};

export default nextConfig;
