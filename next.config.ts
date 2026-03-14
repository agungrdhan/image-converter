import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Acknowledge Turbopack for dev; production build uses --webpack (see package.json)
  // so webpack() config below applies to all Vercel production builds.
  turbopack: {},

  async headers() {
    return [
      {
        // COOP + COEP required for SharedArrayBuffer (multi-threaded WASM codecs)
        source: "/(.*)",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
      {
        // Ensure .wasm files in /public/wasm/ are served with the correct MIME type
        source: "/wasm/:file*.wasm",
        headers: [
          { key: "Content-Type", value: "application/wasm" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
    ];
  },

  webpack(config, { dev }) {
    // Required for @jsquash WASM codecs to load correctly
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };

    // Vercel restores webpack's filesystem cache between deployments.
    // When chunk content-hashes change (due to code updates) the cached
    // references become stale and trigger a RealContentHashPlugin error.
    // Disabling the cache in production prevents this cross-deployment
    // corruption while keeping fast rebuilds in local dev.
    if (!dev) {
      config.cache = false;
    }

    // Keep all @jsquash codec packages in a single dedicated chunk.
    // This prevents webpack from splitting or inlining the dynamic
    // WASM module loading code, which would corrupt the binary.
    const splitChunks = config.optimization.splitChunks;
    if (splitChunks && splitChunks !== false) {
      config.optimization.splitChunks = {
        ...splitChunks,
        cacheGroups: {
          ...(splitChunks.cacheGroups ?? {}),
          jsquashCodecs: {
            test: /[\\/]node_modules[\\/]@jsquash[\\/]/,
            name: "jsquash-codecs",
            chunks: "all" as const,
            priority: 20,
            enforce: true,
          },
        },
      };
    }

    return config;
  },
};

export default nextConfig;
