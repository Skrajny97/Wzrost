import AVFoundation
import Network
import SafariServices
import UIKit
import WebKit

/// The one screen of the app: the game's page over the whole screen, and
/// over it the app's own words when the page cannot speak for itself
/// (SystemView): at the launch, without a connection, in an app too old.
final class GameViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let server = GameServer(base: App.server)
    private lazy var files: ClientFiles = {
        do { return try ClientFiles.onThisPhone() } catch { fatalError("The app was built without the page's files: \(error)") }
    }()
    private lazy var updater = ClientUpdater(files: files, build: App.build, serverVersion: { [server] in try await server.version() }, fetch: { [server] in try await server.file($0) })
    private lazy var webView = makeWebView()
    private let cover = SystemView()
    private let network = NWPathMonitor()
    private var hasNetwork = true

    private enum Phase { case starting, offline, playing, tooOld }
    private var phase = Phase.starting

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = App.background
        // The game's sounds keep quiet with the phone's silent switch, and
        // the player's own music plays on.
        try? AVAudioSession.sharedInstance().setCategory(.ambient)

        for each in [webView, cover] {
            each.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(each)
            NSLayoutConstraint.activate([
                each.topAnchor.constraint(equalTo: view.topAnchor),
                each.bottomAnchor.constraint(equalTo: view.bottomAnchor),
                each.leadingAnchor.constraint(equalTo: view.leadingAnchor),
                each.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            ])
        }
        cover.onRetry = { [weak self] in self?.retry() }
        Notifications.shared.server = server
        network.pathUpdateHandler = { [weak self] path in
            Task { @MainActor in self?.networkChanged(path.status != .unsatisfied) }
        }
        network.start(queue: .main)
        #if DEBUG
        // The app's own tests (InsightTests) run inside it, without the game.
        if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil { return }
        Probe.shared.start(webView)
        #endif
        start()
    }

    private func makeWebView() -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(ClientSchemeHandler(files: files, fetch: { [server] in try await server.file($0) }), forURLScheme: App.scheme)
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.addUserScript(Bridge.introduction())
        configuration.userContentController.addScriptMessageHandler(Bridge(server: server, updater: updater, game: self), contentWorld: .page, name: Bridge.name)

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.backgroundColor = App.background
        webView.underPageBackgroundColor = App.background
        webView.scrollView.backgroundColor = App.background
        // The page keeps clear of the notch and the home bar itself
        // (viewport-fit=cover and env(safe-area-inset-*) in styles.css).
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsLinkPreview = false
        // Back with a swipe from the edge, as in Safari.
        webView.allowsBackForwardNavigationGestures = true
        #if DEBUG
        webView.isInspectable = true
        #endif
        return webView
    }

    // MARK: Start

    /// The newest version first, if it comes soon; then the page.
    private func start() {
        phase = .starting
        cover.quiet()
        cover.isHidden = false
        Task {
            let slow = Task {
                try await Task.sleep(for: .seconds(1.5))
                if phase == .starting { cover.say(Texts.updating) }
            }
            let outcome = await soon(seconds: 15) { [updater] in await updater.check() }
            slow.cancel()
            switch outcome {
            case .offline: showOffline()
            case .appTooOld: showTooOld()
            default: load()
            }
        }
    }

    /// The outcome of `work`, or nil when it takes longer: it goes on then,
    /// for the page's next load.
    private func soon<Result: Sendable>(seconds: Double, _ work: @escaping @MainActor () async -> Result) async -> Result? {
        await withCheckedContinuation { continuation in
            var waiting = true
            func answer(_ result: Result?) {
                guard waiting else { return }
                waiting = false
                continuation.resume(returning: result)
            }
            Task { answer(await work()) }
            Task {
                try? await Task.sleep(for: .seconds(seconds))
                answer(nil)
            }
        }
    }

    private func load() {
        cover.quiet()
        webView.load(URLRequest(url: App.page))
    }

    /// The page drew its first screen.
    func pageShown() {
        guard phase == .starting else { return }
        phase = .playing
        #if DEBUG
        Probe.shared.mark("shown")
        #endif
        UIView.animate(withDuration: 0.25) { self.cover.alpha = 0 } completion: { _ in
            if self.phase == .playing { self.cover.isHidden = true }
            self.cover.alpha = 1
        }
        Notifications.shared.open = { [weak self] hash in self?.webView.evaluateJavaScript("location.hash = '\(hash)'", completionHandler: nil) }
        // The phone's address for notifications may change between starts.
        Task { await Notifications.shared.signUpAgain() }
        Store.shared.waiting = { [weak self] in self?.webView.evaluateJavaScript("window.dispatchEvent(new Event('insight-purchase'))", completionHandler: nil) }
        Store.shared.listen()
    }

    // MARK: Connection

    /// A request of the page's did not reach the server. Only a phone
    /// without a network gets the app's screen over a running game; a server
    /// that is silent for a moment gets the page's own short message.
    func requestFailed() {
        if phase == .playing, !hasNetwork { showOffline() }
    }

    private func showOffline() {
        phase = .offline
        cover.say("\(Texts.offline)\n\n\(Texts.offlineMore)", button: Texts.retry)
        cover.isHidden = false
    }

    func showTooOld() {
        phase = .tooOld
        cover.say(Texts.tooOld)
        cover.isHidden = false
    }

    private func networkChanged(_ present: Bool) {
        hasNetwork = present
        if present, phase == .offline { retry() }
    }

    private func retry() {
        guard phase == .offline, !cover.isAsking else { return }
        cover.isAsking = true
        Task {
            let outcome = await updater.check()
            // Long enough to see that the tap did something.
            try? await Task.sleep(for: .seconds(0.4))
            cover.isAsking = false
            guard phase == .offline, outcome != .offline else { return }
            if outcome == .appTooOld { return showTooOld() }
            if webView.url == nil || outcome == .ready {
                phase = .starting
                load()
            } else {
                phase = .playing
                cover.isHidden = true
                webView.evaluateJavaScript("window.dispatchEvent(new Event('insight-online'))", completionHandler: nil)
            }
        }
    }

    // MARK: Links

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if url.scheme == App.scheme, url.path.isEmpty || url.path == "/" { return .allow }
        openOutside(url)
        return .cancel
    }

    /// A link to open in a new card.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { openOutside(url) }
        return nil
    }

    /// The site's own pages (the terms, the privacy policy) in a browser over
    /// the game; any other address in its app or in the phone's browser.
    private func openOutside(_ url: URL) {
        var url = url
        if url.scheme == App.scheme {
            // The API is not a page: signing in goes through SignIn.
            guard !url.path.hasPrefix("/api/"), var address = URLComponents(url: App.server, resolvingAgainstBaseURL: false) else { return }
            address.path = url.path
            address.query = url.query()
            guard let page = address.url else { return }
            url = page
        }
        switch url.scheme {
        case "https" where url.host() == App.server.host():
            let page = SFSafariViewController(url: url)
            page.preferredControlTintColor = .label
            present(page, animated: true)
        case "https", "http", "mailto":
            UIApplication.shared.open(url)
        default:
            break
        }
    }

    func share(text: String, link: String) {
        var items: [Any] = text.isEmpty ? [] : [text]
        if let url = URL(string: link), url.scheme == "https" { items.append(url) }
        guard !items.isEmpty else { return }
        present(UIActivityViewController(activityItems: items, applicationActivities: nil), animated: true)
    }

    // MARK: The page's process

    /// The phone took the page's memory back (the app was long in the
    /// background, say): the page starts anew under the logo.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        #if DEBUG
        Probe.shared.mark("page-process-ended")
        #endif
        start()
    }
}
