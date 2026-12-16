import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PECConnect — Punjab Engineering College",
    short_name: "PECConnect",
    description: "Official student and alumni network for Punjab Engineering College, Chandigarh.",
    start_url: "/home",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#9E1B24",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
