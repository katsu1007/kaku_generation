import SwiftUI
import WebKit
import UIKit

/// 水道概算の iPhone アプリ。中の web フォルダに、水道概算（suido/）と、カクジェネの読み取り（reader.html・js・old・vendor）を入れて kaku:// で開く。
/// カクジェネのアプリ（ios/Sources/KakuApp.swift）と同じ作り。前の水道概算のアプリ（1つの HTML を file:// で開いていた）と
/// 同じ名札（com.katsu.suido）・同じ保存の鍵（suido-state）なので、上から入れれば現場・単価・会社情報はそのまま残る
@main
struct SuidoApp: App {
    var body: some Scene {
        WindowGroup {
            WebView()
                .ignoresSafeArea()
        }
    }
}

/// アプリの中の web フォルダを kaku://app/ として配る
/// （file:// だと PDF図面を読む部品が動かないため）
final class BundleScheme: NSObject, WKURLSchemeHandler {
    static let scheme = "kaku"
    private let root = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path.hasSuffix("/") { path += "index.html" }
        var file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        /// ./old/ のようなフォルダのアドレスは、中の index.html を返す（URL.path は最後の / を落とすので、本当にフォルダかで見る）
        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: file.path, isDirectory: &isDir), isDir.boolValue {
            file = file.appendingPathComponent("index.html")
        }
        guard file.path.hasPrefix(root.standardizedFileURL.path),
              let data = try? Data(contentsOf: file) else {
            let res = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!
            task.didReceive(res)
            task.didFinish()
            return
        }
        let res = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                  headerFields: ["Content-Type": BundleScheme.mime(file.pathExtension),
                                                 "Content-Length": String(data.count),
                                                 "Cache-Control": "no-cache"])!
        task.didReceive(res)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "json": return "application/json"
        case "css": return "text/css"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "webmanifest": return "application/manifest+json"
        case "wasm": return "application/wasm"
        case "md", "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}

/// 入力した見積もりと単価をこの携帯の中に保存する（前のアプリと同じ場所）
final class Store: NSObject, WKScriptMessageHandler {
    static let key = "suido-state"
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if let json = message.body as? String { UserDefaults.standard.set(json, forKey: Store.key) }
    }
}

/// 前のアプリは file:// で開いていたので、なぞる時の写真・画面の明るさ（localStorage）は file:// の方に残っている。
/// 最初の1回だけ、見えない画面で file:// の中身を読んで渡す。読めない時・10秒かかった時は、そのまま始める（次の起動でもう一度試す）
final class OldPage: NSObject, WKNavigationDelegate {
    static let key = "suido-moved"
    private var web: WKWebView?
    private var done: ((String) -> Void)?
    func read(_ then: @escaping (String) -> Void) {
        guard !UserDefaults.standard.bool(forKey: OldPage.key),
              let url = Bundle.main.url(forResource: "old-storage", withExtension: "html", subdirectory: "web") else { then("{}"); return }
        done = then
        let w = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        w.navigationDelegate = self
        web = w
        w.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in self?.finish("{}", "時間切れ") }
    }
    /// 引き継ぎがどうなったか（動作確認で見る）
    private(set) var note = "済んでいる"
    private func finish(_ s: String, _ why: String) { guard let d = done else { return }; done = nil; note = why; web = nil; d(s) }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("JSON.stringify(Object.assign({}, localStorage))") { [weak self] v, _ in
            guard let s = v as? String, let d = s.data(using: .utf8), (try? JSONSerialization.jsonObject(with: d)) is [String: Any] else { self?.finish("{}", "中を読めない"); return }
            UserDefaults.standard.set(true, forKey: OldPage.key)
            self?.finish(s, "読めた")
        }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish("{}", "開けない \((error as NSError).code)") }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finish("{}", "開けない \((error as NSError).code)") }
}

/// 共有メニューを出す（CSV・PDF共通）
func presentShareSheet(for url: URL) {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let window = scenes.flatMap({ $0.windows }).first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first,
          var top = window.rootViewController else { return }
    while let presented = top.presentedViewController { top = presented }
    let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
    sheet.popoverPresentationController?.sourceView = top.view
    top.present(sheet, animated: true)
}

/// CSVをファイルにして共有メニュー（ファイルに保存・LINE・AirDropなど）
final class Sharer: NSObject, WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let dict = message.body as? [String: Any],
              let name = dict["name"] as? String else { return }
        let safeName = name.replacingOccurrences(of: "/", with: "_")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
        if let b64 = dict["b64"] as? String, !b64.isEmpty, let data = Data(base64Encoded: b64) {
            // JWW・DXF などのバイトのままのファイル
            do { try data.write(to: url, options: .atomic) } catch { return }
        } else {
            guard let text = dict["text"] as? String else { return }
            do { try text.write(to: url, atomically: true, encoding: .utf8) } catch { return }
        }
        DispatchQueue.main.async { presentShareSheet(for: url) }
    }
}

/// 見積書のHTMLを見えないブラウザで開いて、PDFにしてから共有メニューを出す
final class PDFMaker: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    private var web: WKWebView?
    private var fileName = "見積書.pdf"
    private var timer: Timer?
    private var paper = CGRect(x: 0, y: 0, width: 595.2, height: 841.8)   // A4縦

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let dict = message.body as? [String: Any],
              let name = dict["name"] as? String,
              let html = dict["html"] as? String else { return }
        DispatchQueue.main.async {
            if self.web != nil { return }   // 作っている途中なら何もしない
            var fn = name.replacingOccurrences(of: "/", with: "_")
            if !fn.lowercased().hasSuffix(".pdf") { fn += ".pdf" }
            self.fileName = fn
            let pw = (dict["w"] as? Double) ?? 595.2, ph = (dict["h"] as? Double) ?? 841.8
            self.paper = CGRect(x: 0, y: 0, width: pw, height: ph)
            let w = WKWebView(frame: self.paper, configuration: WKWebViewConfiguration())
            w.navigationDelegate = self
            self.web = w
            w.loadHTMLString(html, baseURL: nil)
            self.timer?.invalidate()
            self.timer = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in self?.web = nil }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.render(webView) }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { web = nil }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { web = nil }

    private func render(_ webView: WKWebView) {
        timer?.invalidate()
        let renderer = UIPrintPageRenderer()
        renderer.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)
        let paper = self.paper
        let printable = paper.insetBy(dx: 34, dy: 38)
        renderer.setValue(NSValue(cgRect: paper), forKey: "paperRect")
        renderer.setValue(NSValue(cgRect: printable), forKey: "printableRect")
        let data = NSMutableData()
        UIGraphicsBeginPDFContextToData(data, paper, nil)
        let pages = max(renderer.numberOfPages, 1)
        renderer.prepare(forDrawingPages: NSRange(location: 0, length: pages))
        for i in 0..<pages {
            UIGraphicsBeginPDFPage()
            renderer.drawPage(at: i, in: UIGraphicsGetPDFContextBounds())
        }
        UIGraphicsEndPDFContext()
        web = nil
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        do { try data.write(to: url, options: .atomic) } catch { return }
        presentShareSheet(for: url)
    }
}

/// ネットのリンクはアプリの外（Safari）で開く。確認ダイアログも出す
final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
    private func openOutside(_ url: URL?) -> Bool {
        guard let url = url, let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" else { return false }
        UIApplication.shared.open(url)
        return true
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if openOutside(navigationAction.request.url) { decisionHandler(.cancel) } else { decisionHandler(.allow) }
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        _ = openOutside(navigationAction.request.url)
        return nil
    }
    private func topVC() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard let window = scenes.flatMap({ $0.windows }).first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first,
              var top = window.rootViewController else { return nil }
        while let p = top.presentedViewController { top = p }
        return top
    }
    /// confirm()（案件の削除など）
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard let top = topVC() else { completionHandler(false); return }
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "キャンセル", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        top.present(a, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard let top = topVC() else { completionHandler(); return }
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        top.present(a, animated: true)
    }
}

struct WebView: UIViewRepresentable {
    let store = Store()
    let sharer = Sharer()
    let pdfMaker = PDFMaker()
    let oldPage = OldPage()
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        controller.add(store, name: "store")
        controller.add(sharer, name: "share")
        controller.add(pdfMaker, name: "pdf")

        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.setURLSchemeHandler(BundleScheme(), forURLScheme: BundleScheme.scheme)
        config.websiteDataStore = .default()

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        if #available(iOS 16.4, *) { webView.isInspectable = true }

        oldPage.read { old in
            // 前回の内容を、ページが読み込まれる前に渡す（読み取りの裏のページには渡さない）
            let saved = UserDefaults.standard.string(forKey: Store.key) ?? "null"
            controller.addUserScript(WKUserScript(source: "window.__nativeState = \(saved); window.__moved = \"\(oldPage.note)\";", injectionTime: .atDocumentStart, forMainFrameOnly: true))
            controller.addUserScript(WKUserScript(source: "(function(o){try{for(var k in o)if(/^suido-(photo-|theme$)/.test(k)&&localStorage.getItem(k)===null)localStorage.setItem(k,o[k])}catch(e){}})(\(old));", injectionTime: .atDocumentStart, forMainFrameOnly: true))
            webView.load(URLRequest(url: URL(string: "\(BundleScheme.scheme)://app/suido/index.html")!))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
