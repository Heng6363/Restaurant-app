import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "គ្រប់គ្រងហាង — បញ្ជាទិញ & ស្តុក",
    short_name: "គ្រប់គ្រងហាង",
    description: "គ្រប់គ្រងការបញ្ជាទិញ ស្តុក និងទប់ស្កាត់ការបំប៉ោងវិក្កយបត្រ",
    lang: "km",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f5f4",
    theme_color: "#186250",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
