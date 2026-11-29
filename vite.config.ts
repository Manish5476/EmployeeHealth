import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  base: process.env.VITE_BASE || "/EmployeeHealth/",
  plugins: [tsconfigPaths(), tailwindcss(), viteReact()],
  server: {
    port: 3000,
  },
});
