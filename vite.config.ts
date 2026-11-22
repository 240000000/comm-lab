import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 部署在仓库子路径 /comm-lab/ 下；本地开发仍走根路径。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/comm-lab/' : '/',
  plugins: [react()],
  build: {
    // 拆包之后主包应该明显小于 500 kB；超过这个数就说清是哪一块，不是只留一句警告。
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // 把 React 单独拎出去：它不随业务代码变，命中缓存的机会最大。
        // Rollup 4 起 manualChunks 只收函数形式，对象写法会直接报类型错。
        manualChunks(id: string) {
          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
}))
