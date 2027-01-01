import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // global-error renders outside the root layout, where next/link cannot be used.
    files: ["src/app/global-error.tsx"],
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {
    // A leading underscore marks a parameter kept for its signature, on purpose.
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
    "next-env.d.ts",
    // Freebuff Sites (OpenNext/Wrangler) build output and generated config.
    ".open-next/**",
    ".wrangler/**",
    "freebuff-sites-build/**",
    "freebuff.open-next.config.ts",
    ".logs/**",
  ]),
]);
