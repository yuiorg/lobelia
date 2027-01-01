import { createHash } from 'node:crypto'

/**
 * 「遊び方」の中身から作る目印。中身が変わると、目印も変わる。ビルドのときだけ使う。
 * 出てくる絵の名前（data- の値）と文だけを見るので、改行や、見た目のためのクラスを変えても同じになる。
 * パソコンだけの説明を変えても、スマホでは未読に戻らないように、[マウス向け, 指向け] の2つを作る。
 */
export function helpVersions(items: string): [mouse: string, touch: string] {
  const without = (other: string) => {
    const shown = items.replace(new RegExp(`<li class="[^"]*\\b${other}\\b[^"]*">.*?</li>`, 'gs'), '')
    const content = shown
      .replace(/<!--.*?-->/gs, '')
      .replace(/<[^>]*>/g, (tag) => `<${[...tag.matchAll(/\sdata-[\w-]+="([^"]*)"/g)].map(([, value]) => value).join()}>`)
      .replace(/\s/g, '')
    return createHash('sha256').update(content).digest('hex').slice(0, 12)
  }
  return [without('for-touch'), without('for-mouse')]
}
