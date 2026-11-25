import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  globalIgnores([
    // Next's defaults, restated because a custom globalIgnores replaces them.
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
  ]),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          ignoreRestSiblings: true,
        },
      ],
      // New in eslint-config-next 16. Flags 5 existing setState-in-effect
      // patterns; turned off to keep the Next 16 upgrade focused.
      // TODO: fix those 5 places, then remove this line.
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
