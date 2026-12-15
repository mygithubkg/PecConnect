import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PEC Connect",
    short_name: "PEC Connect",
    description: "A private community for PEC students and alumni.",
    start_url: "/home",
    display: "standalone",
    background_color: "#f6f7fa",
    theme_color: "#253858",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
