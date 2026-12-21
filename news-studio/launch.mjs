import electron from "electron";
import { spawn } from "node:child_process";
delete process.env.ELECTRON_RUN_AS_NODE;
spawn(electron, process.argv.includes("--local") ? [".", "--local"] : ["."], {
  stdio: "inherit",
}).on("exit", (code) => (process.exitCode = code ?? 1));
