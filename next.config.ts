import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
  // Next 16 logs every Server Action call with its arguments in dev, which
  // would print passwords from the sign-in, sign-up and delete-account forms.
  logging: {
    serverFunctions: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ifvazkiatwdsj2kr.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
