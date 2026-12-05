import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Every page reads the database or a cookie on each request, so nothing is prerendered.
const nextConfig: NextConfig = {
  // The development badge covers the bottom buttons on a phone.
  devIndicators: false,
  // Development only: a phone on the same Wi-Fi opens the app at the address of this computer.
  // Without this, Next.js blocks its development connection from that address, and no button works on the phone.
  allowedDevOrigins: Object.values(networkInterfaces()).flatMap((list) => list ?? [])
    .filter((net) => net.family === "IPv4" && !net.internal).map((net) => net.address),
};

export default nextConfig;
