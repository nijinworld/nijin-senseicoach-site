// 500KB をこえる画像を、同じ住所（ファイル名・拡張子）のまま小さくする部品。
//   長い辺 2000px まで・JPEG 画質 82・WebP 画質 80・PNG は透明があれば可逆のまま、無ければ色を減らす。
//   小さくならない（95% 以上の大きさ）ものは元のまま。
const fs = require('fs');
const LIMIT = 500 * 1024, MAXSIDE = 2000;

function loadSharp() {
  const tries = [process.env.SHARP_DIR, 'E:/wpmig-1208/imgtool/node_modules/sharp', 'sharp'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch {} }
  return null;
}

async function shrinkBuffer(sharp, buf, ext) {
  ext = ext.toLowerCase();
  const meta = await sharp(buf, { animated: true }).metadata();
  if ((meta.pages || 1) > 1) return null; // 動く画像は触らない
  let img = sharp(buf).rotate();
  const w = meta.orientation >= 5 ? meta.height : meta.width, h = meta.orientation >= 5 ? meta.width : meta.height;
  if (Math.max(w, h) > MAXSIDE) img = img.resize({ width: w >= h ? MAXSIDE : null, height: h > w ? MAXSIDE : null, withoutEnlargement: true });
  let out;
  if (ext === 'jpg' || ext === 'jpeg') out = await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  else if (ext === 'webp') out = await img.webp({ quality: 80, alphaQuality: 100 }).toBuffer();
  else if (ext === 'png') {
    const stats = meta.hasAlpha ? await sharp(buf).stats() : null;
    const transparent = meta.hasAlpha && !stats.isOpaque;
    if (transparent) out = await img.png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toBuffer();
    else out = await img.png({ compressionLevel: 9, palette: true, quality: 90, dither: 1.0 }).toBuffer();
  } else return null;
  if (out.length >= buf.length * 0.95) return null;
  return out;
}

async function shrinkFile(sharp, file) {
  const ext = (file.match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  if (!/^(jpe?g|png|webp)$/i.test(ext)) return null;
  const st = fs.statSync(file);
  if (st.size <= LIMIT) return null;
  const buf = fs.readFileSync(file);
  let out;
  try { out = await shrinkBuffer(sharp, buf, ext); } catch (e) { return { file, before: st.size, after: st.size, error: e.message }; }
  if (!out) return { file, before: st.size, after: st.size, kept: true };
  fs.writeFileSync(file, out);
  return { file, before: st.size, after: out.length };
}


// 使い方：node tools/shrink-images.cjs [フォルダ（既定は site）] [--dry]
//   写しなおし（sync-from-wordpress.cjs）のあとにも after-sync-zs-shrink-images.cjs から自動で動く。
//   sharp は E:/wpmig-1208/imgtool（または環境変数 SHARP_DIR）から読む。無いときは何もせずに知らせるだけ。
if (require.main === module) (async () => {
  const path = require('path');
  const args = process.argv.slice(2), dry = args.includes('--dry');
  const root = path.resolve(args.find(a => !a.startsWith('--')) || path.join(__dirname, '..', 'site'));
  const sharp = loadSharp();
  if (!sharp) { console.log('画像を小さくする：sharp が見つからないので、今回は飛ばしました（SHARP_DIR を指定してください）。'); return; }
  const files = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(jpe?g|png|webp)$/i.test(e.name) && fs.statSync(p).size > LIMIT) files.push(p); } })(root);
  let n = 0, b = 0, a = 0, kept = 0, err = 0;
  for (const f of files) {
    if (dry) { b += fs.statSync(f).size; n++; continue; }
    const r = await shrinkFile(sharp, f);
    if (!r) continue;
    if (r.error) { err++; console.log('  読めない：' + path.relative(root, f) + ' ' + r.error); continue; }
    if (r.kept) { kept++; continue; }
    n++; b += r.before; a += r.after;
  }
  const mb = x => (x / 1048576).toFixed(1) + 'MB';
  console.log(dry ? `画像を小さくする（試し）：500KB をこえる画像 ${n} 個・${mb(b)}` : `画像を小さくする：${n} 個 ${mb(b)} → ${mb(a)}（小さくならず元のまま ${kept} 個・読めない ${err} 個）`);
})();
