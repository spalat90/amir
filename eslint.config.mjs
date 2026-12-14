import { readdirSync } from "node:fs";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** Every bounded context: a folder in src/contexts/. A new context is covered as soon as it exists. */
const CONTEXTS = readdirSync(new URL("./src/contexts", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

// Packages the domain must never see: frameworks, the ORM, SDKs, I/O.
const FRAMEWORKS_AND_IO = [
  "next",
  "next/*",
  "react",
  "react-dom",
  "drizzle-orm",
  "drizzle-orm/*",
  "pg",
  "@supabase/*",
  "zod",
  "server-only",
  "fs",
  "node:*",
];

/**
 * Inside a context, its own files are imported relatively; through the alias, a context may
 * reach another one only by its public API (and never its page views in `ui`).
 */
const ONLY_PUBLIC_APIS = [
  {
    group: ["@/contexts/*/*", "!@/contexts/*/public-api"],
    message: "Contexts talk only through @/contexts/<ctx>/public-api; import your own context's files relatively.",
  },
  {
    group: ["@/server/db"],
    importNames: ["getDb", "asOwner", "closeDb"],
    message: "Contexts get a database bound to the owner from the composition root; only the Db type may be imported.",
  },
];

/** Relative paths that climb out of one context into another. */
function relativeIntoOtherContexts(own) {
  const others = CONTEXTS.filter((ctx) => ctx !== own);
  if (others.length === 0) return [];
  return [
    {
      group: others.flatMap((ctx) => [`../${ctx}/*`, `../../${ctx}/*`, `../../../${ctx}/*`, `../../../../${ctx}/*`]),
      message: "Import @/contexts/<ctx>/public-api instead of another context's files.",
    },
  ];
}

const contextFiles = {
  files: ["src/contexts/**/*.{ts,tsx}"],
  rules: { "no-restricted-imports": ["error", { patterns: ONLY_PUBLIC_APIS }] },
};

const perContextRelative = CONTEXTS.map((ctx) => ({
  files: [`src/contexts/${ctx}/**/*.{ts,tsx}`],
  ignores: [`src/contexts/${ctx}/domain/**`],
  rules: {
    "no-restricted-imports": ["error", { patterns: [...ONLY_PUBLIC_APIS, ...relativeIntoOtherContexts(ctx)] }],
  },
}));

const slices = {
  files: ["src/contexts/*/features/**/*.{ts,tsx}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          ...ONLY_PUBLIC_APIS,
          {
            group: ["**/infrastructure/*", "@/contexts/*/infrastructure/*"],
            message: "Slices get adapters from the composition root (@/server/container).",
          },
        ],
      },
    ],
  },
};

const domain = {
  files: ["src/contexts/*/domain/**/*.ts"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          { group: FRAMEWORKS_AND_IO, message: "The domain is pure: no framework, ORM, SDK or I/O imports." },
          {
            group: ["**/infrastructure/*", "**/features/*", "@/server/*", "@/app/*"],
            message: "The domain depends on nothing outside itself and the shared kernel.",
          },
          { group: ["@/contexts/*"], message: "The domain may not depend on any context's application code." },
        ],
      },
    ],
  },
};

const sharedKernel = {
  files: ["src/shared/kernel/**/*.ts"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          { group: FRAMEWORKS_AND_IO, message: "The shared kernel is pure." },
          { group: ["@/contexts/*", "@/server/*", "@/app/*"], message: "The shared kernel depends on nothing." },
        ],
      },
    ],
  },
};

// Later blocks win for the same rule: domain and slices override the general context rule.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // `_name` marks a value left out on purpose (a destructured field, an unused argument).
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
    },
  },
  contextFiles,
  ...perContextRelative,
  slices,
  domain,
  sharedKernel,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "var/**"]),
]);

export default eslintConfig;
