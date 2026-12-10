// On Vercel (or with BROWSER_STORAGE=1) projects and media live in the browser (IndexedDB via
// public/sw.js) because serverless functions have no lasting disk; Whisper runs in the browser.
const browserStorage = !!process.env.VERCEL || process.env.BROWSER_STORAGE === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_BROWSER_STORAGE: browserStorage ? "1" : "" },
  // keep serverless bundles small: native Whisper (onnxruntime-node, ~290 MB) only runs self-hosted
  outputFileTracingExcludes: process.env.VERCEL
    ? { "/**": ["./node_modules/onnxruntime-node/**/*", "./node_modules/sharp/**/*", "./node_modules/@img/**/*", "./models/**/*", "./bin/**/*", "./data/**/*", "./stock/**/*", "./public/ort/**/*"] }
    : {},
  // separate build folder for a second server (e.g. NEXT_DIST_DIR=.next-dev next dev -p 3200) â€“ never share .next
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
