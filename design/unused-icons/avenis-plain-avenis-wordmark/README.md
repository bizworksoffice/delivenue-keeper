# アヴェニス文字の下絵（未使用）

ボックスなしのアヴェニスアイコンです。上の文字だけを「Delivenue」から「Avenis」に変えています。書体、色（白）、大きさ、位置は、いまのアイコンの文字と同じです。

この絵はアプリに出していません。設定のアイコン一覧にも入っていません。サービスワーカーも読み込みません。

ファイルは、他のアイコンと同じ4サイズです。512が元の絵です。SVGはありません。

- `avenis-plain-avenis-wordmark-512.png`
- `avenis-plain-avenis-wordmark-192.png`
- `avenis-plain-avenis-wordmark-180.png`
- `avenis-plain-avenis-wordmark-32.png`

あとから `/full/` の5つ目の選択肢にする手順:

1. 上の4つの PNG を `icons/` にコピーする。
2. `index.html` の `AVENIS_ICONS` に1行足す。id は `avenis-wordmark`、表示名は好きな名前、画像は `./icons/avenis-plain-avenis-wordmark-192.png`。公開用の `APP_ICONS` には足さない。
3. `applyBrand()` に、`id === 'avenis-wordmark'` かつ `plusEnabled()` の分岐を足す。192、512、180、32 を上のファイルに向ける。
4. `sw.js` の `ASSETS` に4つのパスを足し、`CACHE` の番号を1つ上げる。
5. `node tools/build-full.js` を実行する。
6. 公開ページ（`/`）は、これまでどおり黒と白の2つだけにする。この絵は `/full/` だけに出す。
