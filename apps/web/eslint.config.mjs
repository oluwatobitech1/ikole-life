import vitals from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const config = [
  ...vitals, ...ts,
  { rules: { "no-restricted-imports": ["error", { patterns: [{ group: ["firebase-admin", "firebase-admin/*", "@ikole/server", "**/packages/server/**"], message: "Server-only: never import this in the web app." }] }] } },
  { ignores: [".next/**", "next-env.d.ts"] },
];
export default config;
