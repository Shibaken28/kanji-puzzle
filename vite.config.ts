import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // ✅ この行を追加または修正してください
  base: '/<あなたのリポジトリ名>/',
})