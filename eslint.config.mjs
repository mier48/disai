import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/", "runs/", "disai/"] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      complexity: ["error", 16],
      eqeqeq: "error",
      "max-depth": ["error", 4],
      "max-lines-per-function": ["error", { max: 90, skipBlankLines: true, skipComments: true }],
      "no-control-regex": "off",
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-var": "error",
      "prefer-const": "error",
    },
  },
];
