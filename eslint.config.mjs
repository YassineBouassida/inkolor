import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Physical left/right Tailwind classes break the Arabic (RTL) layout: use ms-/me-/ps-/pe-,
// inset-s-/inset-e-, border-s/border-e, rounded-s/rounded-e, text-start/text-end instead.
const physicalClass =
  // Margin/padding classes always have a value (`pr-4`), so "présentoirs" doesn't match.
  /(^|[\s:])-?(scroll-)?[mp][lr]-|(^|[\s:])-?(border-[lr]|rounded-[lr]|rounded-[tb][lr])\b|(^|[\s:])-?(left|right)-|(^|[\s:])(text|float|clear)-(left|right)\b/
    .source;
const physicalClassMessage =
  "Use logical Tailwind classes (ms-, me-, ps-, pe-, inset-s-, inset-e-, text-start…) so the layout flips in Arabic.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx}"],
    // Box and display geometry name panels "left-in", "right-top"…: not CSS, no layout to flip.
    ignores: ["lib/box/**", "lib/display/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: `Literal[value=/${physicalClass}/]`, message: physicalClassMessage },
        {
          selector: `TemplateElement[value.raw=/${physicalClass}/]`,
          message: physicalClassMessage,
        },
      ],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["i18n/navigation.tsx", "components/locale-switcher.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          name: "next/link",
          message:
            "Import Link from @/i18n/navigation: it localizes the URL and turns off prefetching (see that file).",
        },
      ],
    },
  },
  {
    // CommonJS files (server.cjs, the startup file for Plesk): require() is how they import.
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
