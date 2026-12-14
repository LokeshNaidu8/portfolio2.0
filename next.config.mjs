/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,
  devIndicators: false,
  transpilePackages: ["three"],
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
  // Next.js 16.5 native Turbopack configuration (replaces legacy webpack hook for faster builds & lower memory)
  turbopack: {
    resolveAlias: {
      sharp: { browser: "./lib/empty-module.js" },
      "onnxruntime-node": { browser: "./lib/empty-module.js" },
    },
  },
  // Next.js 16.5 production & bundle optimizations
  experimental: {
    optimizePackageImports: ["lucide-react", "@heroui/react", "framer-motion", "gsap", "three"],
    inlineCss: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
