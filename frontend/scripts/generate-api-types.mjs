import { spawnSync } from "node:child_process";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";
const executable = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(
  executable,
  ["openapi-typescript", `${apiBaseUrl.replace(/\/$/, "")}/docs`, "-o", "src/lib/api/generated.ts"],
  { stdio: "inherit", shell: process.platform === "win32" },
);

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
