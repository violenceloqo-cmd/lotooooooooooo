import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disabled: React 19 Strict Mode double-mounts the R3F Canvas in dev,
  // which causes the WebGL context to be lost ("THREE.WebGLRenderer: Context Lost.").
  reactStrictMode: false,
  // Client-readable config without a NEXT_PUBLIC_ prefix (Vercel Config vars).
  env: {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SOLANA_CLUSTER: process.env.SOLANA_CLUSTER,
    LOTTO_TOKEN_MINT: process.env.LOTTO_TOKEN_MINT,
  },
};

export default nextConfig;
