/** @type {import('next').NextConfig} */
const nextConfig = {
  // separate build folder for a second server (e.g. NEXT_DIST_DIR=.next-dev next dev -p 3200) – never share .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: false,
  serverExternalPackages: ["@huggingface/transformers"],
  experimental: { serverActions: { bodySizeLimit: "4gb" } },
  webpack: (config, { isServer }) => {
    // transformers.js: never bundle the Node-only backends into the browser build.
    if (!isServer) {
      config.resolve.alias = { ...config.resolve.alias, sharp$: false, "onnxruntime-node$": false };
    } else {
      config.externals = [...(config.externals || []), "node:sqlite"];
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
        ],
      },
    ];
  },
};
export default nextConfig;
