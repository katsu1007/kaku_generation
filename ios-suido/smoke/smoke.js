/* 模擬の iPhone（シミュレーター）での動作確認。build-suido-ipa.yml の smoke だけが使い、配るアプリには入れない */
;(async () => {
  const o = { 開き方: location.protocol, 前回の現場名: J().name, 写真の引き継ぎ: localStorage.getItem('suido-photo-smoke') };
  const post = (name, text) => webkit.messageHandlers.share.postMessage({ name, text });
  try {
    const t = Date.now(), r = await cadRead(new File([window.__dxf], 'smoke.dxf')), c = {};
    r.fx.forEach(x => { c[x.t] = (c[x.t] || 0) + 1; });
    o.前の読み取りに戻った = !!r.old; o.器具 = c; o.線 = r.segs.length; o.ミリ秒 = Date.now() - t;
  } catch (e) { o.読み取りの失敗 = String(e && e.message || e); }
  try { J().name = '動作確認の現場'; save(); await deliverPDF('smoke.pdf', estimateHTML(), { w: 595.2, h: 841.8 }); } catch (e) { o.PDFの失敗 = String(e && e.message || e); }
  setTimeout(() => post('smoke.json', JSON.stringify(o)), 4000);
})();
