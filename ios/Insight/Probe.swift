#if DEBUG
import Foundation
import Network
import UIKit
import WebKit

/// For the simulator's tests (ios/InsightUITests, .github/workflows/ios.yml),
/// never in a released app: what happened when (Documents/probe.jsonl), the
/// files fetched from the server because the app does not carry them, and a
/// way for the tests to look at the page, as their taps find only what the
/// page names aloud. Listens only on the machine itself and only when
/// started with `-InsightRemote <port>`; `-InsightFresh YES` signs out first.
@MainActor
final class Probe {
    static let shared = Probe()

    private var listener: NWListener?
    private weak var webView: WKWebView?
    private let log = URL.documentsDirectory.appending(path: "probe.jsonl")

    func start(_ webView: WKWebView) {
        self.webView = webView
        mark("window")
        let number = UserDefaults.standard.integer(forKey: "InsightRemote")
        guard number > 0, let port = NWEndpoint.Port(rawValue: UInt16(clamping: number)) else { return }
        UserDefaults.standard.set(number, forKey: "InsightRemote")
        listen(port)
        // The phone closes the app's connections while it is in the
        // background.
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.listen(port) }
        }
    }

    private func listen(_ port: NWEndpoint.Port) {
        listener?.stateUpdateHandler = nil
        listener?.cancel()
        let parameters = NWParameters.tcp
        parameters.requiredInterfaceType = .loopback
        parameters.allowLocalEndpointReuse = true
        listener = try? NWListener(using: parameters, on: port)
        listener?.newConnectionHandler = { [weak self] connection in
            connection.start(queue: .main)
            Task { @MainActor in self?.read(connection, Data()) }
        }
        // The port may still belong to the listener from before: then again
        // in a moment.
        listener?.stateUpdateHandler = { [weak self] state in
            guard case .failed = state else { return }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(0.5))
                self?.listen(port)
            }
        }
        listener?.start(queue: .main)
    }

    // MARK: What happened

    /// Seconds since the app's process began.
    func mark(_ name: String) { write(["mark": name, "seconds": (Date().timeIntervalSince(Self.processStart) * 1000).rounded() / 1000]) }
    func fetched(_ path: String) { write(["fetched": path]) }
    func failed(_ path: String, _ error: Error) { write(["failed": path, "code": (error as NSError).code, "seconds": Date().timeIntervalSince(Self.processStart).rounded()]) }
    func page(_ message: [String: Any]) { write(message) }

    private func write(_ entry: [String: Any]) {
        guard var line = try? JSONSerialization.data(withJSONObject: entry, options: .withoutEscapingSlashes) else { return }
        line.append(0x0A)
        if let file = try? FileHandle(forWritingTo: log) {
            defer { try? file.close() }
            _ = try? file.seekToEnd()
            try? file.write(contentsOf: line)
        } else {
            try? line.write(to: log)
        }
    }

    private static let processStart: Date = {
        var info = kinfo_proc()
        var size = MemoryLayout<kinfo_proc>.stride
        var name: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
        guard sysctl(&name, 4, &info, &size, nil, 0) == 0 else { return Date() }
        let start = info.kp_proc.p_un.__p_starttime
        return Date(timeIntervalSince1970: Double(start.tv_sec) + Double(start.tv_usec) / 1_000_000)
    }()

    /// The page as the phone's graphics hold it: WebKit keeps each part of
    /// the page that moves, fades or has a filter as a layer of its own, a
    /// picture of its whole size in the graphics memory. How many there are,
    /// how much they take (4 bytes a pixel) and the largest.
    private func layers(of webView: WKWebView) -> String {
        var found: [(name: String, mb: Double)] = []
        var filters = 0
        func look(_ layer: CALayer) {
            guard !layer.isHidden else { return }
            if !(layer.filters ?? []).isEmpty { filters += 1 }
            if layer.contents != nil {
                let scale = layer.contentsScale
                let size = "\(Int(layer.bounds.width))×\(Int(layer.bounds.height))"
                found.append((size, layer.bounds.width * layer.bounds.height * scale * scale * 4 / 1_048_576))
            }
            for each in layer.sublayers ?? [] { look(each) }
        }
        look(webView.layer)
        let largest = found.sorted { $0.mb > $1.mb }.prefix(10).map { "\($0.name): \(Int($0.mb.rounded())) MB" }.joined(separator: ", ")
        return "\"\(found.count) warstw, \(Int(found.reduce(0) { $0 + $1.mb }.rounded())) MB, z filtrem \(filters); największe \(largest)\""
    }

    // MARK: Looking at the page

    /// The body of a JavaScript function, ended by a zero byte; the answer is
    /// what it returns, as JSON.
    private func read(_ connection: NWConnection, _ before: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] data, _, ended, error in
            let all = before + (data ?? Data())
            Task { @MainActor in
                guard let self else { return }
                if let end = all.firstIndex(of: 0) {
                    let answer = await self.evaluate(String(decoding: all[..<end], as: UTF8.self))
                    connection.send(content: Data(answer.utf8), contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in connection.cancel() })
                } else if !ended, error == nil {
                    self.read(connection, all)
                } else {
                    connection.cancel()
                }
            }
        }
    }

    private func evaluate(_ body: String) async -> String {
        guard let webView else { return "null" }
        if body == "layers" { return layers(of: webView) }
        return await withCheckedContinuation { continuation in
            webView.callAsyncJavaScript("return JSON.stringify((await (async () => { \(body) })()) ?? null)", arguments: [:], in: nil, in: .defaultClient) { result in
                switch result {
                case .success(let value): continuation.resume(returning: value as? String ?? "null")
                case .failure(let error): continuation.resume(returning: "{\"error\":\"\((error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? "failed")\"}")
                }
            }
        }
    }
}
#endif
