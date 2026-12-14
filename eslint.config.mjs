import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const FRAMER_MOTION_BAN = {
  name: "framer-motion",
  message:
    "Use 'motion/react' instead of 'framer-motion' — same library already installed; importing both ships two copies.",
};

const HEX_SELECTORS = [
  {
    selector: "Literal[value=/#[0-9a-fA-F]{3,8}\\b/]",
    message:
      "Raw hex colour: use theme tokens (bg-primary, text-muted-foreground, border-border…) so light/dark mode keep working.",
  },
  {
    selector: "TemplateElement[value.cooked=/#[0-9a-fA-F]{3,8}\\b/]",
    message:
      "Raw hex colour: use theme tokens (bg-primary, text-muted-foreground, border-border…) so light/dark mode keep working.",
  },
];

const LOCAL_STORAGE_SELECTORS = [
  {
    selector: "MemberExpression[object.name='localStorage']",
    message:
      "Do not touch localStorage directly — use lib/student-storage.ts (the one temporary storage adapter).",
  },
  {
    selector:
      "MemberExpression[object.object.name='window'][object.property.name='localStorage']",
    message:
      "Do not touch localStorage directly — use lib/student-storage.ts (the one temporary storage adapter).",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Agent worktree copies of this repo — linting them only adds phantom warnings.
    ".delta/**",
  ]),
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            FRAMER_MOTION_BAN,
            {
              name: "pg",
              message:
                "Only lib/db.ts may import 'pg'. Use the pool/tx/rows helpers from lib/db.ts.",
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", ...HEX_SELECTORS, ...LOCAL_STORAGE_SELECTORS],
    },
  },
  {
    // Components run on the client — server libraries must never be imported here.
    files: ["components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            FRAMER_MOTION_BAN,
            {
              name: "pg",
              message:
                "Only lib/db.ts may import 'pg'. Use the pool/tx/rows helpers from lib/db.ts.",
            },
          ],
          patterns: [
            {
              regex: "^@/lib/(engine|db|session|admin|demo|razorpay|token)$",
              message:
                "Server-only lib: components are client code. Call a server action (app/**/actions.ts) instead.",
            },
            {
              regex: "^(\\.\\./)+lib/(engine|db|session|admin|demo|razorpay|token)$",
              message:
                "Server-only lib: components are client code. Call a server action (app/**/actions.ts) instead.",
            },
          ],
        },
      ],
    },
  },
  {
    // lib/db.ts is the one blessed 'pg' importer.
    files: ["lib/db.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [FRAMER_MOTION_BAN] },
      ],
    },
  },
  {
    // lib/student-storage.ts is the one blessed localStorage user.
    files: ["lib/student-storage.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...HEX_SELECTORS],
    },
  },
]);

export default eslintConfig;
