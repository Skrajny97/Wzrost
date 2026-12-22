import UniformTypeIdentifiers
import WebKit

/// Answers the page's requests for its own files at insight://app: from the
/// phone when they are here (ClientFiles), otherwise from the server, kept
/// for the next time. The API does not go this way (Bridge).
@MainActor
final class ClientSchemeHandler: NSObject, WKURLSchemeHandler {
    private let files: ClientFiles
    private let fetch: @Sendable (String) async throws -> Data
    /// The page may drop a request at any moment, and an answer to a dropped
    /// one is an error.
    private var open: [ObjectIdentifier: Task<Void, Never>] = [:]
    /// The same picture asked for several times at once is fetched once.
    private var fetching: [String: Task<Data, Error>] = [:]

    /// The site's own headers (src/client/_headers), as far as they concern a
    /// page that has no server at its address.
    private static let policy = "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

    init(files: ClientFiles, fetch: @escaping @Sendable (String) async throws -> Data) {
        self.files = files
        self.fetch = fetch
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        open[id] = Task {
            await answer(task, id)
            open[id] = nil
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        open.removeValue(forKey: ObjectIdentifier(task))?.cancel()
    }

    private func answer(_ task: any WKURLSchemeTask, _ id: ObjectIdentifier) async {
        guard let url = task.request.url else { return }
        let path = url.path.isEmpty ? "/" : url.path
        // A new page begins: from here on it runs the newest whole set.
        if path == "/" {
            files.switchToPending()
            #if DEBUG
            Probe.shared.mark("page \(files.current.version)")
            #endif
        }
        do {
            guard let data = try await contents(of: path) else {
                try send(task, id, url, status: 404, type: "text/plain", data: Data())
                return
            }
            try send(task, id, url, status: 200, type: Self.type(of: path), data: data, range: task.request.value(forHTTPHeaderField: "Range"))
        } catch {
            guard open[id] != nil, !Task.isCancelled else { return }
            task.didFailWithError(error)
        }
    }

    private func contents(of path: String) async throws -> Data? {
        switch files.place(of: path) {
        case .file(let file):
            return try await Task.detached(priority: .userInitiated) { try Data(contentsOf: file, options: .mappedIfSafe) }.value
        case .server(let hash):
            #if DEBUG
            Probe.shared.fetched(path)
            #endif
            let running = fetching[path] ?? Task { [fetch] in try await fetch(path) }
            fetching[path] = running
            defer { fetching[path] = nil }
            do {
                let data = try await running.value
                if let hash { files.keepMedia(data, path: path, hash: hash) }
                return data
            } catch GameServer.Refusal.answer(404) {
                return nil
            }
        case .nowhere:
            return nil
        }
    }

    /// The whole file, or the part a player of sound or film asks for: they
    /// begin with "bytes=0-1" and play nothing without a 206 answer.
    private func send(_ task: any WKURLSchemeTask, _ id: ObjectIdentifier, _ url: URL, status: Int, type: String, data: Data, range: String? = nil) throws {
        guard open[id] != nil, !Task.isCancelled else { return }
        var headers = [
            "Content-Type": type,
            "Content-Security-Policy": Self.policy,
            "X-Content-Type-Options": "nosniff",
            "Accept-Ranges": "bytes",
            // The page asks again each time and the answer comes from the
            // phone: a kept copy could outlive a switch to a newer set.
            "Cache-Control": Self.isPicture(url.path) ? "max-age=3600" : "no-store",
        ]
        var status = status
        var body = data
        if status == 200, let range, let part = Self.part(range, of: data.count) {
            status = 206
            body = data.subdata(in: part)
            headers["Content-Range"] = "bytes \(part.lowerBound)-\(part.upperBound - 1)/\(data.count)"
        }
        headers["Content-Length"] = String(body.count)
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else { throw URLError(.badServerResponse) }
        task.didReceive(response)
        task.didReceive(body)
        task.didFinish()
    }

    /// "bytes=first-last", "bytes=first-" or "bytes=-count" as offsets of the file.
    static func part(_ range: String, of size: Int) -> Range<Int>? {
        guard size > 0, let match = range.wholeMatch(of: #/bytes=(\d*)-(\d*)/#) else { return nil }
        let (first, last) = (Int(match.1), Int(match.2))
        switch (first, last) {
        case (let first?, let last?) where first <= last && first < size: return first..<min(last + 1, size)
        case (let first?, nil) where first < size: return first..<size
        case (nil, let count?) where count > 0: return max(0, size - count)..<size
        default: return nil
        }
    }

    private static func isPicture(_ path: String) -> Bool { path.hasPrefix("/art/") }

    static func type(of path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "", "html": "text/html; charset=utf-8"
        case "js": "text/javascript; charset=utf-8"
        case "css": "text/css; charset=utf-8"
        case "json": "application/json"
        case "woff2": "font/woff2"
        case "mp3": "audio/mpeg"
        case let other: UTType(filenameExtension: other)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}
