import { defineConfig } from "vite";
// rutas relativas: el resultado de dist/ funciona en cualquier carpeta de un servidor estático
export default defineConfig({ base: "./", build: { chunkSizeWarningLimit: 900 } });
