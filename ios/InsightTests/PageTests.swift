import WebKit
import XCTest

@testable import Insight

/// Stage 0 of the build plan: whether WebKit does, for a page at the app's
/// own address, what the game needs: modules, storage, sounds, films,
/// pictures on a canvas, the policy of the scripts and answers through the
/// app. The files are the game's own, read from the repository beside.
@MainActor
final class PageTests: XCTestCase {
    private static let client = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().appending(path: "src/client")
    private static let music = "/audio/music/victory-v1.mp3"
    private static let picture = "/art/narrator/narrator.png"

    /// The pictures of the server that a release drew anew: at first those of
    /// the repository, then these.
    private final class Replaced: @unchecked Sendable {
        private let lock = NSLock()
        private var files: [String: Data] = [:]
        func set(_ path: String, _ data: Data) { lock.withLock { files[path] = data } }
        func data(_ path: String) throws -> Data? { lock.withLock { files[path] } }
    }
    private let replaced = Replaced()

    private var folder: URL!
    private var window: UIWindow!
    private var webView: WKWebView!

    private final class Echo: NSObject, WKScriptMessageHandlerWithReply {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
            (["heard": message.body, "from": "\(message.frameInfo.securityOrigin.protocol)://\(message.frameInfo.securityOrigin.host)"] as [String: Any], nil)
        }
    }

    override func setUp() async throws {
        folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        let web = folder.appending(path: "web")
        try FileManager.default.createDirectory(at: web, withIntermediateDirectories: true)
        let pages = [
            "/index.html": "<!doctype html><script>window.inline = true</script><script type=\"module\" src=\"/one.js\"></script><body></body>",
            "/one.js": "import { two } from './two.js'; window.modules = two;",
            "/two.js": "export const two = 2;",
        ]
        for (path, text) in pages { try Data(text.utf8).write(to: web.appending(path: String(path.dropFirst()))) }
        try JSONEncoder().encode(ClientManifest(version: "1", minAppBuild: 1, code: pages.mapValues { ClientFiles.hash(of: Data($0.utf8)) }, media: [:])).write(to: web.appending(path: "client-manifest.json"))
        let files = try ClientFiles(bundle: web, storage: folder.appending(path: "storage"), caches: folder.appending(path: "caches"), build: 1)

        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let replaced = replaced
        configuration.setURLSchemeHandler(ClientSchemeHandler(files: files) { try replaced.data($0) ?? Data(contentsOf: Self.client.appending(path: String($0.dropFirst()))) }, forURLScheme: App.scheme)
        configuration.userContentController.addScriptMessageHandler(Echo(), contentWorld: .page, name: Bridge.name)
        webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 300, height: 300), configuration: configuration)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        window = UIWindow(windowScene: scene)
        window.windowLevel = .alert
        window.rootViewController = UIViewController()
        window.rootViewController?.view.addSubview(webView)
        window.isHidden = false
        webView.load(URLRequest(url: App.page))
        // Longer than it takes: the shared machine is slow at times.
        for _ in 0..<400 where try await run("return window.modules === 2") as? Bool != true { try await Task.sleep(for: .seconds(0.1)) }
    }

    override func tearDown() async throws {
        window.isHidden = true
        try? FileManager.default.removeItem(at: folder)
    }

    private func run(_ body: String) async throws -> Any? {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Any?, Error>) in
            webView.callAsyncJavaScript(body, arguments: [:], in: nil, in: .page) { continuation.resume(with: $0.map { $0 as Any? }) }
        }
    }

    func testPage() async throws {
        let seen = try await run("""
            localStorage.setItem('a', 'b');
            const answer = await window.webkit.messageHandlers.insight.postMessage({ type: 'hello' });
            return {
              origin: location.origin, secure: isSecureContext, modules: window.modules, inline: window.inline === true,
              kept: localStorage.getItem('a'), heard: answer.heard.type, from: answer.from,
              clipboard: 'clipboard' in navigator, share: 'share' in navigator, worker: 'serviceWorker' in navigator, vibrate: 'vibrate' in navigator,
              agent: navigator.userAgent,
            };
            """) as? [String: Any]
        print("PAGE \(seen ?? [:])")
        XCTAssertEqual(seen?["origin"] as? String, "insight://app")
        XCTAssertEqual(seen?["modules"] as? Int, 2)
        XCTAssertEqual(seen?["inline"] as? Bool, false, "the policy of the scripts does not hold")
        XCTAssertEqual(seen?["kept"] as? String, "b")
        XCTAssertEqual(seen?["heard"] as? String, "hello")
        XCTAssertEqual(seen?["from"] as? String, "insight://app")
    }

    func testPictureOnACanvas() async throws {
        let seen = try await run("""
            const image = new Image();
            image.src = '\(Self.picture)';
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
            return { width: image.naturalWidth, pixels: context.getImageData(0, 0, 1, 1).data.length, blob: blob?.size ?? 0 };
            """) as? [String: Any]
        XCTAssertGreaterThan(seen?["width"] as? Int ?? 0, 0)
        XCTAssertEqual(seen?["pixels"] as? Int, 4)
        XCTAssertGreaterThan(seen?["blob"] as? Int ?? 0, 0)
    }

    /// A sheet of frames has its frames and size in its address (sheetUrl in
    /// scenes.js), so that after a release that draws it anew the page never
    /// cuts the old picture, kept by the browser, by the new numbers. The app
    /// finds the file all the same, and shows the new one there.
    func testASheetDrawnAnew() async throws {
        let size = { (address: String) in
            try await self.run("const i = new Image(); i.src = '\(address)'; await i.decode(); return i.naturalWidth + '×' + i.naturalHeight") as? String
        }
        let path = "/art/scenes/mounts/horse.png"
        let before = try await size("\(path)?24x139x119")
        XCTAssertNotNil(before)
        replaced.set(path, try Data(contentsOf: Self.client.appending(path: "art/scenes/mounts/bison.png")))
        let after = try await size("\(path)?24x163x118")
        XCTAssertNotEqual(before, after, "the old sheet under the new address")
        let drawn = try await run("""
            document.body.insertAdjacentHTML('beforeend', '<div id="sheet" style="width:10px;height:10px;background:url(\(path)?24x163x118)"></div>');
            await new Promise((done) => setTimeout(done, 500));
            return performance.getEntriesByType('resource').filter((one) => one.name.includes('horse.png')).length;
            """)
        print("SHEET before \(before ?? "-"), after \(after ?? "-"), at the old address \((try? await size("\(path)?24x139x119")) ?? "-"), entries \(drawn ?? "-")")
    }

    func testEffects() async throws {
        let seen = try await run("""
            const data = await (await fetch('\(Self.music)')).arrayBuffer();
            const size = data.byteLength;
            const context = new OfflineAudioContext(1, 44100, 44100);
            const buffer = await new Promise((resolve, reject) => context.decodeAudioData(data, resolve, reject));
            return { size, seconds: buffer.duration };
            """) as? [String: Any]
        print("EFFECTS \(seen ?? [:])")
        XCTAssertGreaterThan(seen?["seconds"] as? Double ?? 0, 1)
    }

    /// Muted only as the game does it: its films, never a sound of its own.
    /// On iOS 27 a muted <audio> ends as soon as it begins.
    private func plays(_ element: String, _ source: String, muted: Bool = false) async throws -> [String: Any]? {
        try await run("""
            const player = document.createElement('\(element)');
            player.muted = \(muted); player.playsInline = true;
            document.body.append(player);
            player.src = \(source);
            const error = await player.play().then(() => null, (error) => String(error));
            const end = Date.now() + 8000;
            while (Date.now() < end && !(player.currentTime > 0.3)) await new Promise((resolve) => setTimeout(resolve, 100));
            const seen = { at: player.currentTime, length: player.duration, width: player.videoWidth ?? 0, error: error ?? player.error?.message ?? null };
            // A seek asks for a part from the middle.
            if (seen.length > 2) { player.currentTime = seen.length / 2; await new Promise((resolve) => setTimeout(resolve, 1000)); seen.after = player.currentTime; }
            player.remove();
            return seen;
            """) as? [String: Any]
    }

    func testMusic() async throws {
        let blob = try await plays("audio", "URL.createObjectURL(await (await fetch('\(Self.music)')).blob())")
        print("MUSIC blob \(blob ?? [:])")
        XCTAssertGreaterThan(blob?["at"] as? Double ?? 0, 0.3)
        let direct = try await plays("audio", "'\(Self.music)'")
        print("MUSIC direct \(direct ?? [:])")
        XCTAssertGreaterThan(direct?["at"] as? Double ?? 0, 0.3)
        for way in ["element", "buffer"] {
            let loudest = try await heard(way)
            print("MUSIC heard by \(way) \(loudest)")
            XCTAssertGreaterThan(loudest, 0.01, "nothing is heard of a sound by \(way)")
        }
    }

    /// The loudest that comes out of the page's own sound graph within some
    /// seconds, the way the game makes it: the music from an <audio> through
    /// it (music.js), the effects and the narrator from decoded files
    /// (sound.js).
    private func heard(_ way: String) async throws -> Double {
        try await run("""
            const context = new AudioContext();
            const listener = context.createAnalyser(); listener.fftSize = 2048;
            const data = await (await fetch('\(Self.music)')).blob();
            let player = null;
            if ('\(way)' === 'element') {
              player = new Audio(); context.createMediaElementSource(player).connect(listener); player.src = URL.createObjectURL(data);
            } else {
              const source = context.createBufferSource(); source.buffer = await context.decodeAudioData(await data.arrayBuffer()); source.connect(listener); source.start();
            }
            listener.connect(context.destination);
            await Promise.race([context.resume().then(() => player?.play()).catch(() => {}), new Promise((resolve) => setTimeout(resolve, 4000))]);
            const wave = new Float32Array(listener.fftSize); let loudest = 0; const end = Date.now() + 15000;
            while (Date.now() < end && loudest < 0.02) { listener.getFloatTimeDomainData(wave); for (const one of wave) loudest = Math.max(loudest, Math.abs(one)); await new Promise((resolve) => setTimeout(resolve, 50)); }
            player?.pause(); await context.close().catch(() => {});
            return loudest;
            """) as? Double ?? 0
    }

    func testFilm() async throws {
        let folder = Self.client.appending(path: "video/siege-tutorial")
        let film = try XCTUnwrap(FileManager.default.enumerator(at: folder, includingPropertiesForKeys: nil)?.compactMap { $0 as? URL }.first { $0.pathExtension == "mp4" })
        let path = String(film.path.dropFirst(Self.client.path.count))
        try await playsFilm(path, muted: true)
        // This one has a sound track: loud, and muted when the player has the
        // sounds off (wigilia.js).
        try await playsFilm("/video/wigilia/mikolaj.mp4", muted: false)
        try await playsFilm("/video/wigilia/mikolaj.mp4", muted: true)
    }

    private func playsFilm(_ path: String, muted: Bool) async throws {
        let seen = try await plays("video", "'\(path)'", muted: muted)
        print("FILM \(path) \(muted ? "muted" : "loud") \(seen ?? [:])")
        XCTAssertGreaterThan(seen?["at"] as? Double ?? 0, 0.3)
        XCTAssertGreaterThan(seen?["width"] as? Int ?? 0, 0)
    }
}
