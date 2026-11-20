import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
        coverage: {
            provider: "v8",
            include: ["src/**/*.ts"],
            exclude: ["src/server.ts"],
            reporter: ["text", "html"],
            thresholds: { statements: 60, branches: 60, functions: 60, lines: 60 },
        },
    },
});
