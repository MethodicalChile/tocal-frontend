import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [vue(), tailwindcss()],

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  // Rastrea todas las vistas al arrancar, para que Vite no fuerce recargas al descubrir dependencias.
  optimizeDeps: {
    entries: ['index.html', 'src/**/*.vue'],
  },

  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // index queda con el código del shell; lo demás va en chunks propios que se cachean aparte.
        manualChunks(id) {
          if (id.includes('node_modules/@lucide/vue')) return 'vendor-icons';
          // ECharts por módulos (src/lib/echarts.js): se pide solo en rutas con gráficos.
          if (/node_modules\/(echarts|zrender)\//.test(id)) return 'vendor-charts';
          if (id.includes('node_modules/vue') || id.includes('node_modules/@vue')) return 'vendor-vue';
          if (/node_modules\/(motion-v|motion-dom|motion-utils|framer-motion)\//.test(id)) return 'vendor-motion';
          if (/node_modules\/(reka-ui|@floating-ui|aria-hidden|tailwind-merge|class-variance-authority|clsx|ohash|@formkit\/auto-animate|defu)\//.test(id)) return 'vendor-ui';
          if (id.includes('/src/maquetas/data/')) return 'maquetas-datos';
          // Sin chunk manual para modules/administration: arrastraba código compartido a la carga inicial.
        },
      },
    },
  },

  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,

    allowedHosts: [
      'sediment-immunize-cottage.ngrok-free.dev',
    ],

    proxy: {
      '/api': {
        target: process.env.TOCAL_API_PROXY || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
