// 媒体ファイル（files）API。認証必須。月・ファイル名の限定操作のみ。
// 全クエリを呼び出し元 tenant_id にスコープする（クロステナント漏洩防止・主たる防御＝アプリ層）。
import { sbFetch, fetchAllPages, eq, requireAuth } from './_lib/util.js';
import { evaluateAuth, sendBlock, resolveTenant, tenantFailStatus } from './_lib/auth-gate.js';

const TABLE = 'files';
const UUID_RE = /^[0-9a-f-]{36}$/i;
const MONTH_RE = /^\d{4}-\d{2}$/;

export default async function handler(req, res) {
  // 認証ゲート（workspace-hub JWT を JWKS 検証 / 既定は監視のみ・ブロックしない）。
  // AUTH_ENFORCE=on のときだけブロック。既存の LINE SSO Cookie 認証（requireAuth）とは併存。
  const auth = await evaluateAuth({
    authHeader: req.headers.authorization,
    cookieHeader: req.headers.cookie,
    method: req.method,
    path: '/api/files',
  });
  if (!auth.allowed) return sendBlock(res, auth);

  if (!requireAuth(req, res)) return;

  // テナント解決（データ分離）。enforce フラグとは独立に常に必須。
  // 未解決（トークン無し / 検証失敗 / tenant_id クレーム欠如）は fail-closed。
  const t = await resolveTenant({
    authHeader: req.headers.authorization,
    cookieHeader: req.headers.cookie,
  });
  if (!t.ok) {
    console.warn(`[files] tenant_unresolved reason=${t.reason}`);
    return res.status(tenantFailStatus(t.reason)).json({ error: 'テナントを特定できませんでした（再ログインしてください）' });
  }
  const tid = t.tenantId;

  try {
    if (req.method === 'GET') {
      const { month, summary } = req.query;
      if (summary) {
        // 1000 件で黙って切れないよう、全ページ取る（ファイルが多いテナントで古い月が一覧から消えないように）
        const rows = await fetchAllPages(`${TABLE}?tenant_id=${eq(tid)}&select=month,row_count&order=id`);
        return res.status(200).json(rows || []);
      }
      if (month) {
        const rows = await sbFetch(`${TABLE}?tenant_id=${eq(tid)}&month=${eq(month)}&select=*&order=uploaded_at`);
        return res.status(200).json(rows || []);
      }
      return res.status(400).json({ error: 'month または summary が必要です' });
    }

    if (req.method === 'POST') {
      const { filename, month, folder_name, row_count } = req.body || {};
      if (!filename || !month) return res.status(400).json({ error: 'filename / month が必要です' });
      if (typeof filename !== 'string' || filename.length > 255) return res.status(400).json({ error: 'filename が不正です' });
      if (typeof month !== 'string' || !MONTH_RE.test(month)) return res.status(400).json({ error: 'month は YYYY-MM の形にしてください' });
      // tenant_id はサーバーで強制（クライアント値は信用しない）。
      const inserted = await sbFetch(TABLE, {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ tenant_id: tid, filename, month, folder_name: folder_name ?? '', row_count: row_count ?? 0 }),
      });
      return res.status(200).json((inserted && inserted[0]) || null);
    }

    if (req.method === 'DELETE') {
      const { filename, id, exceptId } = req.query;
      // tenant スコープ削除（自テナントの file のみ削除可）。
      // files 削除で rows は on delete cascade により連動削除
      if (id) {
        // 1件だけ削除（保存途中で失敗した新しい file の後片付け用）
        if (!UUID_RE.test(id)) return res.status(400).json({ error: 'id が不正です' });
        await sbFetch(`${TABLE}?tenant_id=${eq(tid)}&id=${eq(id)}`, { method: 'DELETE' });
        return res.status(200).json({ ok: true });
      }
      if (!filename) return res.status(400).json({ error: 'filename が必要です' });
      // exceptId 指定時は、そのファイル（新しく保存し終えたもの）を残して同名の古いものだけ消す
      if (exceptId && !UUID_RE.test(exceptId)) return res.status(400).json({ error: 'exceptId が不正です' });
      const except = exceptId ? `&id=neq.${exceptId}` : '';
      await sbFetch(`${TABLE}?tenant_id=${eq(tid)}&filename=${eq(filename)}${except}`, { method: 'DELETE' });
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method Not Allowed' });
  } catch (e) {
    // DB の生のエラー（表・列・制約の名前）はブラウザへ返さずログにだけ残す
    console.error('[files]', e && e.message);
    res.status(500).json({ error: 'ファイルの処理に失敗しました' });
  }
}
