// import { defineConfig } from 'vite';
// import vue from '@vitejs/plugin-vue';

// export default defineConfig({
//   plugins: [vue()],

//   build: {
//     chunkSizeWarningLimit: 650,
//     rollupOptions: {
//       output: {
//         manualChunks(id) {
//           if (id.includes('node_modules/lucide-vue-next')) return 'vendor-icons';
//           if (id.includes('node_modules/vue') || id.includes('node_modules/@vue')) return 'vendor-vue';
//           if (id.includes('/src/modules/administration/')) return 'module-admin';
//         },
//       },
//     },
//   },

//   server: {
//     host: '0.0.0.0',
//     port: 5173,

//     proxy: {
//       '/api': {
//         target: 'http://127.0.0.1:8000',
//         changeOrigin: true,
//       },
//     },
//   },
// });

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [vue()],

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/lucide-vue-next')) return 'vendor-icons';
          if (id.includes('node_modules/vue') || id.includes('node_modules/@vue')) return 'vendor-vue';
          if (id.includes('/src/modules/administration/')) return 'module-admin';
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
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});