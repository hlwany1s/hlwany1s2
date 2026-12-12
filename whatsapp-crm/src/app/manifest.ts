import type { MetadataRoute } from "next";

// Web app manifest — lets admins "Add to Home Screen" on iPhone/iPad and
// install from Chrome/Safari on the Mac. Opens straight to the inbox in
// its own window, branded with the 7lwany logo + chat badge so it's easy
// to tell apart from the storefront and the admin panel.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "واتساب 7lwany Store",
    short_name: "واتساب 7lwany",
    description: "صندوق رسايل واتساب لفريق 7lwany Store",
    lang: "ar",
    dir: "rtl",
    start_url: "/inbox",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#051613",
    theme_color: "#051613",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
