# あそびのひきだし

ブラウザで遊べる、簡単で単純だけど面白いゲームを詰め込んだ引き出し。

**遊ぶ:** https://yuiorg.github.io/lobelia/

| ゲーム | 状態 |
|---|---|
| [ブロック崩し](https://yuiorg.github.io/lobelia/games/breakout/) | 公開中 |
| [マインスイーパー](https://yuiorg.github.io/lobelia/games/minesweeper/) | 公開中 |
| [数字合わせパズル](https://yuiorg.github.io/lobelia/games/number-puzzle/) | 公開中 |
| [ソリティア](https://yuiorg.github.io/lobelia/games/solitaire/) | 公開中 |
| [荷物運びパズル](https://yuiorg.github.io/lobelia/games/warehouse/) | 公開中 |
| [リバーシ](https://yuiorg.github.io/lobelia/games/reversi/) | 公開中 |
| [シューティング](https://yuiorg.github.io/lobelia/games/shooting/) | 公開中 |
| [タイピング](https://yuiorg.github.io/lobelia/games/typing/) | 公開中 |
| [フラッシュ暗算](https://yuiorg.github.io/lobelia/games/flash-math/) | 公開中 |
| [新入りさがし](https://yuiorg.github.io/lobelia/games/newcomer/) | 公開中 |
| [今日のおみくじ](https://yuiorg.github.io/lobelia/games/omikuji/) | 公開中 |
| [すごろく](https://yuiorg.github.io/lobelia/games/sugoroku/) | 公開中 |
| [あみだくじ](https://yuiorg.github.io/lobelia/games/amidakuji/) | 公開中 |
| [ブラックジャック](https://yuiorg.github.io/lobelia/games/blackjack/) | 公開中 |
| [テキサスポーカー](https://yuiorg.github.io/lobelia/games/texas-poker/) | 公開中 |
| [スロット性格診断](https://yuiorg.github.io/lobelia/games/personality-slot/) | 公開中 |

## 手元で動かす

Node.jsとpnpmが必要。

```bash
pnpm install
pnpm dev
```

- `pnpm test`: テスト
- `pnpm test:e2e`: ブラウザでの操作のテスト。入っているChromeで動く（別の場所のChromeを使うときは、環境変数`CHROME_PATH`で指定する）
- `pnpm lint`: Lint
- `pnpm build`: 公開用のファイルを`dist/`に作る

## フォルダ構成

- `index.html`: ゲームの一覧
- `updates.html`: 更新情報
- `updates.json`: 更新情報と、一覧の更新日の元のデータ。ページへは、ビルドのときに`gameList.ts`が入れる
- `games/<ゲーム名>/`: ゲーム1本ごとのページ、処理、テスト、アイコン（`icon.svg`）
- `src/`: 全体で使う見た目と処理
- `src/site/`: サイトの名前の書体、タブとホーム画面のアイコン、一覧の飾り
- `e2e/`: 主な操作を、ブラウザで確かめるテスト

pull requestでは、Lint、テスト、ビルドが動く。`main`に入った変更は、テストを通るとGitHub Pagesに公開される。
