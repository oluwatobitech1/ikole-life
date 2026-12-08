// Starts the built site (build it with NEXT_PUBLIC_USE_EMULATORS=true) for the browser tests.
import { spawn } from "node:child_process";

export default async function setup() {
  const server = spawn("node_modules/.bin/next", ["start", "-p", "3000"], { stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    if (await fetch("http://localhost:3000").then((r) => r.ok, () => false)) return () => { server.kill(); };
    await new Promise((r) => setTimeout(r, 1000));
  }
  server.kill();
  throw new Error("The site did not start. Run the build first.");
}
