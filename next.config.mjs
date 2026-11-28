import withSerwistInit from "@serwist/next";

// PWA service worker (បិទពេល dev ដើម្បីកុំឱ្យ cache រំខាន)
const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
};

export default withSerwist(nextConfig);
