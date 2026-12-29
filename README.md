# lobelia

ブラウザで遊べる、小さなゲーム集。

**遊ぶ:** https://yuiorg.github.io/lobelia/

| ゲーム | 状態 |
|---|---|
| [ブロック崩し](https://yuiorg.github.io/lobelia/games/breakout/) | 公開中 |
| [マインスイーパー](https://yuiorg.github.io/lobelia/games/minesweeper/) | 公開中 |
| [スネーク](https://yuiorg.github.io/lobelia/games/snake/) | 公開中 |
| [数字合わせパズル](https://yuiorg.github.io/lobelia/games/number-puzzle/) | 制作中（遊べます） |

## 手元で動かす

Node.jsとpnpmが必要。

```bash
pnpm install
pnpm dev
```

- `pnpm test`: テスト
- `pnpm lint`: Lint
- `pnpm build`: 公開用のファイルを`dist/`に作る

## フォルダ構成

- `index.html`: ゲームの一覧
- `games/<ゲーム名>/`: ゲーム1本ごとのページ、処理、テスト
- `src/`: 全体で使う見た目と処理

`main`に入った変更は、テストを通るとGitHub Pagesに公開される。
