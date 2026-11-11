import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.0.106", "localhost", "127.0.0.1"],
  // Pin Turbopack's workspace root to this frontend dir. Without this, Next
  // detects a stray lockfile in the home directory and guesses the wrong root.
  turbopack: {
    root: import.meta.dirname,
  },
};

export default nextConfig;
