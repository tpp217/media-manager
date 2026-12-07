# MEDIA-MGR（media-manager）

媒体管理表統合システム v2.0。複数の媒体管理表 Excel を統合し、代理店別タブ確認・代理店別 Excel 出力を行う。

## 構成

```
media-manager/
├── index.html       # メイン HTML
├── login.html       # 単体版（STANDALONE）のログイン画面
├── css/style.css    # スタイル（WorkLedger デザイン・ライト/ダーク・配色切替）
├── js/theme.js      # ライト/ダーク・配色の切替
├── js/db.js         # データアクセス層（/api/files・/api/rows を呼ぶ。保存・前月比較）
├── js/app.js        # 全ロジック（読み込み・統合・タブ・出力・前月差分）
├── api/             # Vercel Functions（files / rows / auth / directory。認証と Supabase への接続はここ）
├── sql/             # 手で適用した SQL の記録（テナント分離）
├── favicon.svg
└── vercel.json
```

ビルドステップなし。Vercel の静的配信 + Functions（`api/`。依存は `jose` だけ）。

## 主要機能

- **フォルダドロップ**: フォルダごとドロップで中の Excel を一括読み込み
- **Excel 統合**: 複数ファイルを 1 データセットに統合
- **代理店タブ**: 出現順に自動生成、タブ切り替えで絞り込み
- **検索・ソート**: リアルタイム検索、列ヘッダーでソート
- **出力**: 統合 Excel（全データ + 代理店別シート）/ 代理店別個別出力
- **書式保持**: ヘッダー色・罫線・金額フォーマット・行固定・フィルター
- **原本色反映**: 読み込んだ Excel の背景色をそのまま出力に反映

## 技術スタック

- 純粋な HTML / CSS / JavaScript（フレームワーク不使用）
- Excel: SheetJS（XLSX）
- フォント: Inter + Noto Sans JP + JetBrains Mono（Google Fonts）
- サーバー側: Vercel Functions（Node・`jose` で workspace-hub の JWT を検証）

## 注意事項

- **Supabase へはサーバー経由でつなぐ**: ブラウザは `js/db.js` から `/api/files`・`/api/rows` を呼び、Functions が service_role で
  Supabase の `files` / `rows` を読み書きする（テナントごとに絞る）。ブラウザに service_role のキーは置かない（単体版ログイン `/login` だけは、公開可の URL・anon キーを `/api/auth/standalone-login` の GET から受け取る）
  （以前の `js/config.js` の匿名キー直書きは撤去済み。ファイルも 2026-12-07 に削除）。Excel の読み込み・統合・出力自体はブラウザ内で完結する
- **`sales-insight` と Supabase プロジェクトを相乗り**: media の DB（`bjxclepuflcjxbjdqbaa`）に `files` / `rows` を持ち、`sales-insight`（`si_` の表）と共有している。混同しない
- **service_role のキーは Functions だけで使う**: ブラウザへ返さない。認証ゲートとテナントの解決は `api/_lib/auth-gate.js`
- **原本色反映**: SheetJS で読んだ cell スタイルを保ったまま書き戻す処理がコアバリュー。`app.js` のスタイル保持ロジックを壊さない
- **デザイン**: WorkLedger デザイン（ライト基調・ダークと配色切替つき）に刷新済み（#8・#28）。以前のサイバーパンク Yellow ではない
- **通知の種類**: `toast()` / `sysLog()` の種類は `info` / `ok` / `success` / `warn` / `error`（`ok` と `success` は同じ緑）。CSS のクラス名もこれに合わせる

## デプロイ

- 本番: `https://media.utinc.dev`
- main マージで Vercel 自動デプロイ
- 旧 GitHub Pages: `https://tpp217.github.io/media-manager/`（保守用）

Git / Vercel 運用はグローバル `~/.claude/CLAUDE.md` に準拠。
