import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const cmd = process.argv[2] || "dev";
const extraArgs = process.argv.slice(3);

const env = { ...process.env };
if (process.platform === "win32" && !env.NEXT_TEST_WASM_DIR) {
  const wasmDir = path.resolve(process.cwd(), "node_modules", "@next", "swc-wasm-nodejs");
  if (fs.existsSync(wasmDir)) {
    env.NEXT_TEST_WASM_DIR = wasmDir;
  }
}

const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextBin, cmd, ...extraArgs], {
  stdio: "inherit",
  env,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
