# 先生キャリアコーチのサイト（senseicoach.nijin.co.jp）

先生キャリアコーチのサイトです。2026年12月に WordPress（Xserver）から、この GitHub の置き場に移しました。住所（senseicoach.nijin.co.jp）は変わりません。

- **速い**：ページを前もって作っておき、そのまま返します。
- **安全**：WordPress の管理画面・プラグイン・ログイン画面がありません（乗っ取られる入口がありません）。
- **AI で直せる**：Claude に「この記事の題を直して」「新しい記事を足して」と頼むと、AI が直して確認用のページを出します。

## 直し方（りくさんへ）
1. Claude（デスクトップアプリ）で、このリポジトリを開く
2. 直したいことを、ふだんの言葉で頼む
3. AI が出した「確認用のページ」を見る
4. よければ PR を承認する → 本番（senseicoach.nijin.co.jp）に出ます

決まりは [CLAUDE.md](CLAUDE.md) にあります（AI はこれを読んでから直します）。

## 中身
| 場所 | 中身 |
|---|---|
| `site/` | サイトのページ・画像（このまま公開されます） |
| `nginx/` | サーバーの設定・古い住所からの転送 |
| `tools/check-site.cjs` | 公開前のチェック（リンク切れ・WordPress の残り・canonical） |
| `tools/gen-sitemap.cjs` | サイトマップ（sitemap.xml・robots.txt）を作り直す |
| `tools/preview-server.cjs` | 自分のパソコンで見る（http://localhost:8790/） |
| `tools/wp-broken.txt` | WordPress のころから切れていたリンク・画像の一覧（直したら消す） |
| `tools/migrate-*.cjs` | WordPress から移したときの道具（1回だけ使ったもの） |
| `cloudbuild.yaml` | 本番（Cloud Run：nijin-senseicoach-site）に出す手順 |
