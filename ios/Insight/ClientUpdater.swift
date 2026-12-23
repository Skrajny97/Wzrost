import Foundation

/// Brings a newer version of the page from the server: the client and the
/// API are deployed together, several times a week, so an app that kept to
/// the set it was built with would soon not fit the server.
@MainActor
final class ClientUpdater {
    enum Outcome: Equatable {
        /// The set in use is the server's.
        case current
        /// A newer one is whole on the phone, for the page's next load.
        case ready
        /// The new files need a newer app.
        case appTooOld
        /// No connection at all.
        case offline
        /// The server answers, but the new set could not be had: the one in
        /// use stays.
        case failed
    }

    /// The app's own copy of the page's code on the server, with its list
    /// (tools/ios-client.mjs): the browser's without the modules that are off.
    static let folder = "/ios"

    private let files: ClientFiles
    /// The server's version (/api/health), or nil when it answers otherwise.
    /// Throws without a connection.
    private let serverVersion: @Sendable () async throws -> String?
    private let fetch: @Sendable (String) async throws -> Data
    private let build: Int
    private var running: Task<Outcome, Never>?

    init(files: ClientFiles, build: Int, serverVersion: @escaping @Sendable () async throws -> String?, fetch: @escaping @Sendable (String) async throws -> Data) {
        self.files = files
        self.build = build
        self.serverVersion = serverVersion
        self.fetch = fetch
    }

    /// One check at a time: whoever asks during one waits for its outcome.
    func check() async -> Outcome {
        if let running { return await running.value }
        let task = Task { await look() }
        running = task
        let outcome = await task.value
        running = nil
        return outcome
    }

    private func look() async -> Outcome {
        let version: String?
        do { version = try await serverVersion() } catch {
            #if DEBUG
            Probe.shared.failed("version", error)
            #endif
            return error.isNoConnection ? .offline : .failed
        }
        guard let version else { return .failed }
        if version == files.pending?.version { return .ready }
        if version == files.current.version { return .current }
        do {
            let manifest = try JSONDecoder().decode(ClientManifest.self, from: await fetch(Self.folder + "/client-manifest.json"))
            if manifest.minAppBuild > build { return .appTooOld }
            if manifest == files.current { return .current }
            try await take(files.missingCode(in: manifest))
            try files.wait(for: manifest)
            return .ready
        } catch {
            return .failed
        }
    }

    /// Fetches the code files, a few at a time; one that fails stops all.
    private func take(_ missing: [(path: String, hash: String)]) async throws {
        var rest = missing[...]
        try await withThrowingTaskGroup(of: (String, String, Data).self) { group in
            func next() {
                guard let file = rest.popFirst() else { return }
                let fetch = self.fetch
                // A page is at its folder's address: the server sends "index.html" there.
                group.addTask { (file.path, file.hash, try await fetch(Self.folder + (file.path == "/index.html" ? "/" : file.path))) }
            }
            for _ in 0..<8 { next() }
            while let (path, hash, data) = try await group.next() {
                try files.keepCode(data, path: path, hash: hash)
                next()
            }
        }
    }
}
