import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { gameList } from './gameList.ts'

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** games/ に置いたフォルダを、すべてゲームのページとして読み込む。 */
const games = Object.fromEntries(readdirSync(page('./games')).map((name) => [name, page(`./games/${name}/index.html`)]))

export default defineConfig({
  // どのパスに置いても動くように、相対パスで読み込む
  base: './',
  plugins: [gameList()],
  // e2e/ は Playwright で動かす
  test: { include: ['{src,games,shelved}/**/*.test.ts'] },
  build: {
    rolldownOptions: {
      input: { index: page('./index.html'), updates: page('./updates.html'), history: page('./history.html'), ...games },
    },
  },
})
