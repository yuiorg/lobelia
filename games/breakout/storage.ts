/**
 * ブラウザに保存した値を読む。なければ null。
 * 保存が禁止されているブラウザでは失敗するが、保存できないだけで遊べるようにする。
 */
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 開いている間だけ有効になる
  }
}
