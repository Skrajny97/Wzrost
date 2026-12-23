import AVFoundation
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
        configuration.setURLSchemeHandler(ClientSchemeHandler(files: files) { try Data(contentsOf: Self.client.appending(path: String($0.dropFirst()))) }, forURLScheme: App.scheme)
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

    private func plays(_ element: String, _ source: String) async throws -> [String: Any]? {
        try await run("""
            const player = document.createElement('\(element)');
            player.muted = true; player.playsInline = true;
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
    }

    /// The trial of the sound under a new iOS: the phone's own players beside
    /// the page's, each way the page has, to tell the simulator without a
    /// sound card from a page that would be silent on a phone.
    func testSoundTrial() async throws {
        let file = Self.client.appending(path: String(Self.music.dropFirst()))
        let session = AVAudioSession.sharedInstance()
        print("MUSIC route \(session.currentRoute.outputs.map(\.portType.rawValue)) rate \(session.sampleRate) category \(session.category.rawValue)")
        let own = try AVAudioPlayer(contentsOf: file)
        let begun = own.play()
        try await Task.sleep(for: .seconds(2))
        print("MUSIC AVAudioPlayer began \(begun) at \(own.currentTime) of \(own.duration)")
        own.stop()
        let player = AVPlayer(url: file)
        player.play()
        try await Task.sleep(for: .seconds(3))
        let length = try await player.currentItem?.asset.load(.duration).seconds ?? -1
        print("MUSIC AVPlayer at \(player.currentTime().seconds) of \(length) status \(player.timeControlStatus.rawValue) reason \(player.reasonForWaitingToPlay?.rawValue ?? "-")")
        player.pause()
        for (name, muted, source) in [("mp3 muted", true, "blob"), ("mp3 loud", false, "blob"), ("wav loud", false, "wav")] {
            let seen = try await run("""
                const events = []; const from = performance.now();
                const wav = () => {
                  const rate = 8000, count = rate * 5, view = new DataView(new ArrayBuffer(44 + count));
                  const text = (at, words) => [...words].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
                  text(0, 'RIFF'); view.setUint32(4, 36 + count, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
                  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true); text(36, 'data'); view.setUint32(40, count, true);
                  for (let i = 0; i < count; i += 1) view.setUint8(44 + i, 128 + Math.round(60 * Math.sin(i / 3)));
                  return new Blob([view.buffer], { type: 'audio/wav' });
                };
                const player = new Audio(); player.muted = \(muted);
                for (const type of ['loadedmetadata', 'durationchange', 'canplay', 'playing', 'waiting', 'stalled', 'suspend', 'pause', 'ended', 'error']) player.addEventListener(type, () => events.push(`${type} ${Math.round(performance.now() - from)} ms, at ${player.currentTime.toFixed(3)} of ${player.duration}`));
                player.src = URL.createObjectURL('\(source)' === 'wav' ? wav() : await (await fetch('\(Self.music)')).blob());
                const refused = await player.play().then(() => null, String);
                const seen = [];
                for (const seconds of [1, 3, 6]) { await new Promise((resolve) => setTimeout(resolve, seconds * 1000 - (performance.now() - from))); seen.push(player.currentTime); }
                return JSON.stringify({ refused, seen, ready: player.readyState, paused: player.paused, ended: player.ended, events });
                """) as? String
            print("MUSIC \(name) \(seen ?? "nothing")")
        }
        for way in ["element", "buffer"] {
            print("MUSIC graph by \(way) \(try await heard(way) ?? "nothing")")
        }
    }

    /// What comes out of the page's own sound graph within some seconds, the
    /// way the game makes it: the music from an <audio> through it (music.js),
    /// the effects and the narrator from decoded files (sound.js).
    private func heard(_ way: String) async throws -> String? {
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
            const refused = await Promise.race([context.resume().then(() => player?.play()).then(() => null, String), new Promise((resolve) => setTimeout(resolve, 4000, 'no answer in 4 s'))]);
            const wave = new Float32Array(listener.fftSize); let loudest = 0; const end = Date.now() + 12000;
            while (Date.now() < end && loudest < 0.02) { listener.getFloatTimeDomainData(wave); for (const one of wave) loudest = Math.max(loudest, Math.abs(one)); await new Promise((resolve) => setTimeout(resolve, 50)); }
            const seen = { refused, loudest, state: context.state, clock: context.currentTime, at: player?.currentTime ?? null, length: player?.duration ?? null };
            player?.pause(); await context.close().catch(() => {});
            return JSON.stringify(seen);
            """) as? String
    }

    func testFilm() async throws {
        let folder = Self.client.appending(path: "video/siege-tutorial")
        let film = try XCTUnwrap(FileManager.default.enumerator(at: folder, includingPropertiesForKeys: nil)?.compactMap { $0 as? URL }.first { $0.pathExtension == "mp4" })
        let path = String(film.path.dropFirst(Self.client.path.count))
        let seen = try await plays("video", "'\(path)'")
        print("FILM \(seen ?? [:])")
        XCTAssertGreaterThan(seen?["at"] as? Double ?? 0, 0.3)
        XCTAssertGreaterThan(seen?["width"] as? Int ?? 0, 0)
    }
}
