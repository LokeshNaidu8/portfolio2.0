import type { NextConfig } from "next";
import path from "node:path";

const IS_PRODUCTION =
  process.env.NODE_ENV === "production" && process.env.ALLOW_AISTUDIO_DEV !== "true";

const SHARED_CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://checkout.razorpay.com https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' ws: wss: data: blob: https://api.razorpay.com https://lumberjack.razorpay.com https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn-lfs.huggingface.co https://cdn.jsdelivr.net",
  "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

const CONTENT_SECURITY_POLICY_DEV = [
  ...SHARED_CSP_DIRECTIVES,
  "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.usercontent.goog https://*.scf.usercontent.goog http://localhost:* http://127.0.0.1:*",
].join("; ");

const CONTENT_SECURITY_POLICY_PROD = [
  ...SHARED_CSP_DIRECTIVES.map((dir) =>
    dir.startsWith("connect-src")
      ? "connect-src 'self' data: blob: https://api.razorpay.com https://lumberjack.razorpay.com https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn-lfs.huggingface.co https://cdn.jsdelivr.net"
      : dir,
  ),
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: !IS_PRODUCTION,
  compress: true,
  productionBrowserSourceMaps: false,
  devIndicators: false,
  transpilePackages: ["three"],
  ...(IS_PRODUCTION
    ? {
        compiler: {
          removeConsole: {
            exclude: ["error"],
          },
        },
      }
    : {}),
  // Allow Next.js 16.5 dev asset & HMR requests from hosted preview/iframe domains
  allowedDevOrigins: [
    "**.run.app",
    "**.googleusercontent.com",
    "**.google.com",
    "**.web.app",
    "**.firebaseapp.com",
    "127.0.0.1",
  ],
  images: {
    formats: ["image/avif", "image/webp"],
  },
  turbopack: {
    resolveAlias: {
      sharp: { browser: "./lib/empty-module.js" },
      "onnxruntime-node": { browser: "./lib/empty-module.js" },
    },
  },
  // Webpack hardening for production builds (`next build --webpack`)
  webpack: (config, { dev, isServer }) => {
    if (!isServer) {
      config.resolve = config.resolve || {};
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        sharp: path.resolve(process.cwd(), "lib/empty-module.js"),
        "onnxruntime-node": path.resolve(process.cwd(), "lib/empty-module.js"),
      };
    }

    if (!dev && !isServer && config.module?.rules) {
      for (const rule of config.module.rules) {
        if (!rule || typeof rule !== "object" || !Array.isArray(rule.oneOf)) continue;
        for (const oneOfRule of rule.oneOf) {
          const uses = Array.isArray(oneOfRule.use) ? oneOfRule.use : [];
          for (const useEntry of uses) {
            if (
              useEntry &&
              typeof useEntry === "object" &&
              typeof useEntry.loader === "string" &&
              useEntry.loader.includes("css-loader") &&
              useEntry.options &&
              typeof useEntry.options === "object" &&
              "modules" in useEntry.options &&
              useEntry.options.modules
            ) {
              useEntry.options.modules = {
                ...(typeof useEntry.options.modules === "object" ? useEntry.options.modules : {}),
                localIdentName: "_[hash:base64:6]",
              };
            }
          }
        }
      }
    }
    return config;
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "@heroui/react", "framer-motion", "gsap", "three"],
    inlineCss: true,
  },
  async headers() {
    if (!IS_PRODUCTION) {
      return [
        {
          source: "/:path*",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY_DEV },
          ],
        },
      ];
    }

    const previewHostRegex =
      "(?:localhost|127\\.0\\.0\\.1|.*\\.aistudio\\.google\\.com|.*\\.googleusercontent\\.com|.*\\.scf\\.usercontent\\.goog|.*\\.webcontainer\\.io|ais-(?:dev|pre)-.*\\.run\\.app)(?::\\d+)?";

    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: previewHostRegex }],
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY_DEV },
        ],
      },
      {
        source: "/:path*",
        missing: [{ type: "host", value: previewHostRegex }],
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY_PROD },
        ],
      },
    ];
  },
};

export default nextConfig;
