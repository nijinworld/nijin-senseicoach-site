// WordPress の今の中身を、もう一度まるごと site/ に写す（引っ越しのあいだ・DNS を切りかえる直前に使う）。
// DNS を Cloud Run に向けたあとは WordPress が見えなくなるので使えません。いつもの編集は GitHub で直接してください。
//   node tools/sync-from-wordpress.cjs
// 流れ：写す（一時フォルダ・E: の下）→ 静的サイトに作り変え → このサイトだけの直し（tools/after-sync-*.cjs があれば）→ サイトマップ → 点検
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const HOSTNAME = (fs.readFileSync(path.join(__dirname, 'check-site.cjs'), 'utf8').match(/const HOST = 'https:\/\/([^']+)'/) || [])[1];
if (!HOSTNAME) { console.error('ホスト名がわかりません'); process.exit(1); }
const TMP = path.join(process.env.SYNC_TMP || 'E:\\wpmig-sync', HOSTNAME + '-' + Date.now());
const run = (file, args) => execFileSync(process.execPath, [path.join(__dirname, file), ...args], { cwd: ROOT, stdio: 'inherit' });
try {
  run('migrate-crawl-wordpress.cjs', [HOSTNAME, TMP]);
  const r = fs.existsSync(path.join(TMP, 'meta.json')) && JSON.parse(fs.readFileSync(path.join(TMP, 'meta.json'), 'utf8'));
  if (!r || r.failed.some(f => !/^(404|403|405|410|414|FS) /.test(f) && !/^301 \/wp-content\//.test(f))) throw new Error('WordPress を読めなかったページがあります（404 以外）。止めました：' + (r ? r.failed.slice(0, 10).join(' / ') : ''));
  run('migrate-build-from-wordpress.cjs', [HOSTNAME, TMP, ROOT]);
  run('migrate-post-build.cjs', [HOSTNAME, TMP, ROOT]);
  run('forms4.cjs', [ROOT, (fs.readFileSync(path.join(ROOT, 'cloudbuild.yaml'), 'utf8').match(/gcloud run deploy nijin-([a-z0-9-]+)-site/) || [])[1]]);
  for (const f of fs.readdirSync(__dirname).filter(f => /^after-sync-.*\.cjs$/.test(f)).sort()) run(f, []);
  run('gen-sitemap.cjs', []);
  run('check-site.cjs', []);
} finally { fs.rmSync(TMP, { recursive: true, force: true }); }
