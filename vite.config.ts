import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** The page promises that nothing is sent anywhere. In the built page the browser enforces it. */
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"
const policy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
}

export default defineConfig({
  base: '/note-takeback/',
  publicDir: 'web/public',
  plugins: [react(), policy],
  build: { modulePreload: { polyfill: false } },
})
