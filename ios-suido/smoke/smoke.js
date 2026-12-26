/* 模擬の iPhone（シミュレーター）での動作確認。build-suido-ipa.yml の smoke だけが使い、配るアプリには入れない */
;(async () => {
  const o = { 開き方: location.protocol, 前回の現場名: J().name, 写真の引き継ぎ: localStorage.getItem('suido-photo-smoke'), 引き継ぎの様子: window.__moved };
  const post = (name, text) => webkit.messageHandlers.share.postMessage({ name, text });
  try {
    const t = Date.now(), r = await cadRead(new File([window.__dxf], 'smoke.dxf')), c = {};
    r.fx.forEach(x => { c[x.t] = (c[x.t] || 0) + 1; });
    o.前の読み取りに戻った = !!r.old; o.器具 = c; o.線 = r.segs.length; o.ミリ秒 = Date.now() - t;
  } catch (e) { o.読み取りの失敗 = String(e && e.message || e); }
  let f;
  try {
    const V = await import('/js/pdfvec.js'), b = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Contents 4 0 R/Resources<<>>>>', '<</Length 40>>stream\n100 100 m 700 100 l 700 500 l S         \nendstream'];
    f = new File(['%PDF-1.4\n' + b.map((x, i) => `${i + 1} 0 obj\n${x}\nendobj\n`).join('') + 'trailer<</Root 1 0 R/Size 5>>\n%%EOF'], 'a.pdf');
    o.カクジェネのPDFの読み方 = await Promise.race([V.pdfVectors(f).then(r => '線 ' + ((r.segs || r.lines || []).length)), new Promise(r => setTimeout(() => r('60秒待っても返ってこない'), 60000))]);
  } catch (e) { o.カクジェネのPDFの読み方 = '失敗：' + (e && e.message || e); }
  try {
    o.水道のPDFの絵 = await Promise.race([f.arrayBuffer().then(pdfToImage).then(r => r.via + ' ' + r.w + '×' + r.h), new Promise(r => setTimeout(() => r('60秒待っても返ってこない'), 60000))]);
  } catch (e) { o.水道のPDFの絵 = '失敗：' + (e && e.message || e); }
  try { J().name = '動作確認の現場'; save(); await deliverPDF('smoke.pdf', estimateHTML(), { w: 595.2, h: 841.8 }); } catch (e) { o.PDFの失敗 = String(e && e.message || e); }
  setTimeout(() => post('smoke.json', JSON.stringify(o)), 4000);
})();
