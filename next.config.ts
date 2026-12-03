import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // experimental: {
  //   agentFeedback: true,
  // },
  // cacheComponents: true,
  // partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        hostname: "co3001-lms-project.t3.tigrisfiles.io",
        port: "",
        protocol: "https",
      },
      {
        hostname: "co3001-lms-project.t3.storage.dev",
        port: "",
        protocol: "https",
      },
      {
        hostname: "avatar.vercel.sh",
        port: "",
        protocol: "https",
      },
      {
        hostname: "avatars.githubusercontent.com",
        port: "",
        protocol: "https",
      },
      {
        hostname: "lh3.googleusercontent.com",
        port: "",
        protocol: "https",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
