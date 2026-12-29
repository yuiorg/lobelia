import { defineConfig } from '@playwright/test'

const url = 'http://localhost:4173/'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: '100%',
  forbidOnly: !!process.env.CI,
  // 押す部品が見つからないときなどに、長く待たない
  timeout: 15_000,
  reporter: 'list',
  use: {
    baseURL: url,
    // ダウンロードで時間を使わないように、入っているChromeを使う。GitHub Actionsの実行環境にも最初から入っている
    channel: 'chrome',
    // 別の場所のChromeやChromiumを使うときに指定する
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
  // 公開するものと同じ、ビルドした後のファイルで確かめる
  webServer: { command: 'pnpm exec vite build && pnpm exec vite preview --port 4173 --strictPort', url },
})
