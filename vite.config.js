import { defineConfig } from 'vite';

// Pre-bundle heavy dependencies up front so the dev server never re-optimises (and reloads) mid-session.
export default defineConfig({
  // GitHub Pages serves the site under /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH || '/',
  optimizeDeps: {
    include: [
      'three',
      'three/examples/jsm/postprocessing/EffectComposer.js',
      'three/examples/jsm/postprocessing/RenderPass.js',
      'three/examples/jsm/postprocessing/UnrealBloomPass.js',
      'three/examples/jsm/postprocessing/ShaderPass.js',
      'three/examples/jsm/postprocessing/OutputPass.js',
      'three/examples/jsm/objects/Lensflare.js',
      'three/examples/jsm/objects/Reflector.js',
      'three/examples/jsm/environments/RoomEnvironment.js',
      'maplibre-gl',
      'gsap', 'gsap/ScrollTrigger', 'lenis',
      'd3-geo', 'topojson-client',
      '@anthropic-ai/sdk',
    ],
  },
  build: { chunkSizeWarningLimit: 2500 },
});
