// 写しなおしのあと、500KB をこえる画像を同じ住所のまま小さくする（2026-12-09 校長「画像は小さくしてください」）。
// zz-（にじいろの保存場所へ上げる）より前に動くよう、名前を zs- にしている。
require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, 'shrink-images.cjs')], { stdio: 'inherit' });
