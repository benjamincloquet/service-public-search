import type { NextConfig } from "next";

// A separate dir lets the browser tests run next to `make dev`.
const config: NextConfig = {
  agentRules: false,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
};

export default config;
