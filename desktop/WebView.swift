import AppKit
import WebKit

/// Hosts the local interface. Only NEAR pages load here; other links open in the browser.
@MainActor
final class WebController: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let view: WKWebView
    var failed: ((String) -> Void)?
    var loaded: (() -> Void)?
    /// Called with the background of the current theme, now and whenever it changes.
    var tinted: ((NSColor) -> Void)?
    private var tint: NSKeyValueObservation?
    private var previews: [NSWindow] = []

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        view = WKWebView(frame: .zero, configuration: config)
        super.init()
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.setValue(false, forKey: "drawsBackground")
        // The interface publishes its background in the theme-color tag.
        tint = view.observe(\.themeColor, options: [.new]) { [weak self] _, _ in
            MainActor.assumeIsolated {
                guard let self, let color = self.view.themeColor else { return }
                self.tinted?(color)
            }
        }
    }

    func load() { view.load(URLRequest(url: view.url.flatMap { LocalServer.isLocal($0) ? $0 : nil } ?? LocalServer.home)) }

    /// True while the interface is saving or holds changes the server refused.
    func hasUnsavedChanges() async -> Bool {
        let script = "!!document.querySelector('.saving,.error,[data-editing],dialog[open]:not(.search)')"
        return (try? await view.evaluateJavaScript(script)) as? Bool ?? false
    }

    private func openExternally(_ url: URL) {
        if ["https", "http", "mailto"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        let isData = url.scheme == "data" && action.shouldPerformDownload
        if action.shouldPerformDownload && (isData || LocalServer.isLocal(url)) { return decisionHandler(.download) }
        if LocalServer.isLocal(url) || url.absoluteString == "about:blank" { return decisionHandler(.allow) }
        if action.navigationType == .linkActivated { openExternally(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping @MainActor (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        // Cancelled navigations and downloads also arrive here.
        if webView === view, code != NSURLErrorCancelled, code != 102 {
            failed?("The connection to the local NEAR server was lost.")
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === view { loaded?() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    // Links with target=_blank: attachment previews stay in the app, the rest goes to the browser.
    func webView(_ webView: WKWebView, createWebViewWith config: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url else { return nil }
        guard LocalServer.isLocal(url) else { openExternally(url); return nil }
        let child = WKWebView(frame: .zero, configuration: config)
        child.navigationDelegate = self
        child.uiDelegate = self
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 820, height: 620),
                              styleMask: [.titled, .closable, .resizable, .miniaturizable],
                              backing: .buffered, defer: false)
        window.title = "Attachment"
        window.isReleasedWhenClosed = false
        window.contentView = child
        window.center()
        window.makeKeyAndOrderFront(nil)
        previews.removeAll { !$0.isVisible }
        previews.append(window)
        return child
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.begin { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    private func alert(_ message: String, cancel: Bool) -> NSAlert {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        if cancel { alert.addButton(withTitle: "Cancel") }
        return alert
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        _ = alert(message, cancel: false).runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        completionHandler(alert(message, cancel: true).runModal() == .alertFirstButtonReturn)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping @MainActor (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.begin { result in
            guard result == .OK, let url = panel.url else { return completionHandler(nil) }
            // The panel already confirmed replacing this file, and WebKit refuses existing paths.
            try? FileManager.default.removeItem(at: url)
            completionHandler(url)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if (error as NSError).code != NSURLErrorCancelled {
            _ = alert("The file could not be downloaded.", cancel: false).runModal()
        }
    }
}
