# 先生キャリアコーチのサイト（senseicoach.nijin.co.jp）を AI で直すときの決まり

このリポジトリは先生キャリアコーチのサイトです。2026-12-08 に WordPress（Xserver）から移しました。住所（ドメイン）は同じです。
ページはすべて `site/` の中の HTML ファイルです。サーバーはそのファイルを返すだけです（ログイン画面・データベース・PHP はありません）。

## 返事
- 担当のりくさんは、エンジニアではありません。返事は日本語で、やさしい言葉で書いてください。
- 直したら、確認用のページのアドレスを必ず伝えてください。

## ファイルの場所
- ページ：`site/<スラッグ>/index.html`（例：`site/about/index.html` → https://senseicoach.nijin.co.jp/about/）
- トップ：`site/index.html`
- 画像：`site/wp-content/uploads/年/月/…`。新しい画像は `site/images/年-月/` に入れてください。
- 古い住所からの転送：`nginx/redirects.conf`
- 見た目（テーマ）：`site/wp-content/themes/`。全ページに効くので、ここは原則さわらない。

## LP（/lp/）
- トップ（/）は `/lp/` に転送します（WordPress のころと同じ）。LP は `site/lp/*.html`（WordPress の外で作った手作りのページ）。画像は `site/lp/images/`。
- LP の申し込み・相談は LINE（lin.ee）へのリンクです。

## 記事一覧の写し（ページの JS が読むもの）
- `site/lp/column.html`・`site/topページ/`・`site/お知らせ/` の一覧は、WordPress のころは API から読んでいました。いまは `site/data/wp-posts/N.json` を読みます（どの N を読むかは `nginx/redirects.conf` の末尾の表）。
- 新しい記事を足したら、その JSON にも足してください。

## 直すときの決まり
1. **1つの変更 = 1つの PR**。main に直接 push しない（main への反映は、担当が PR を確かめてから）。
2. 公開の前に必ず `node tools/check-site.cjs` を通す。「だめ 0件」になるまで直す。
3. フォームの送り先は Studio の受け口（https://studio.nijin.app/api/public/company-contact）の表で決めます。**メールアドレスを HTML に書かない**。項目の名前（name="…"）は受け口と合わせているので変えない。
4. アクセス解析のタグ（G-FNNWKSZCK5）は全ページの <head> に入っています。消さない。新しいページにも同じ形で入れる。
5. ページを新しく作るとき・題名を変えるときは、`<title>`・`<meta name="description">`・`<link rel="canonical">`・OGP（`og:title`・`og:description`・`og:url`・`og:image`）・構造化データ（`application/ld+json`）を、そのページに合わせて全部そろえる。canonical と og:url は `https://senseicoach.nijin.co.jp/<スラッグ>/`。
6. 新しい記事を足したり消したりしたら、`node tools/gen-sitemap.cjs` でサイトマップを作り直し、その記事が出るべき一覧（トップの新着・カテゴリの一覧・関連記事）にも足す。
7. スラッグ（住所）を変えたり、ページを消したりしたら、`nginx/redirects.conf` に「古い住所 → 新しい住所」を足す（検索から来る人が迷子にならないように）。
8. 子ども・保護者・応募者の名前やメールアドレス、写真の使用許可が取れていない写真は載せない。
9. パスワード・APIキー・トークンは、このリポジトリに絶対に入れない。
10. サイト内検索は Google のサイト内検索（`as_sitesearch=senseicoach.nijin.co.jp`）です。コメント欄はありません。
11. `tools/wp-broken.txt` は WordPress のころから切れていたリンク・画像です。直したら、その行を消してください。

## 公開の流れ
1. AI がブランチを作って直し、PR を出す
2. 確認用のページ（Cloud Run のタグ付きの住所）を作る：`gcloud builds submit --region=global --config=cloudbuild.yaml --substitutions=_TAG=<commitの先頭8文字>,_TRAFFIC=none,_PREVIEW=pr-<番号> .`
3. 担当が確認用のページを見て、PR を承認してマージ
4. main に入ったら `gcloud builds submit --region=global --config=cloudbuild.yaml --substitutions=_TAG=<commitの先頭8文字> .` で senseicoach.nijin.co.jp に出る（Cloud Run：nijin-senseicoach-site・プロジェクト nijin-ai-teacher-training・asia-northeast1）
5. ビルドの機械は E2_HIGHCPU_16 以下。同じ commit を2回ビルドしない（出す前に `gcloud artifacts docker images describe asia-northeast1-docker.pkg.dev/nijin-ai-teacher-training/nijin/senseicoach-site:<タグ>` で画像があるか見る）。

## 記事を足す（ブログの新しい記事）
- WordPress の「新規投稿」の代わりに `node tools/add-post.cjs` を使います。やり方は `tools/ADD-POST.md` を読んでください。
- 記事のページを手でコピーして作ったり、一覧ページを手で直したりしないでください（カテゴリの一覧・新着・サイトマップ・記事一覧の写しがずれます）。
