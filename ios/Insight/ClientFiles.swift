import CryptoKit
import Foundation

/// The list of the page's files with their SHA-256 (tools/client-manifest.mjs).
struct ClientManifest: Codable, Equatable {
    let version: String
    /// The oldest build of the app these files work with.
    let minAppBuild: Int
    /// Scripts, styles, fonts: path → whole hash.
    let code: [String: String]
    /// Pictures, sounds, films: path → the first 16 characters of the hash.
    let media: [String: String]
}

/// Where the page's files are on this phone. The app is born with one whole
/// set of them (the bundle's `web` folder); a newer set from the server lies
/// beside it, each file under its hash, and is switched to only once all its
/// code is here, so the page never runs a mix of two versions.
@MainActor
final class ClientFiles {
    enum Place: Equatable {
        case file(URL)
        /// Not on the phone: to fetch from the server and, if a hash is
        /// known, to keep under it.
        case server(hash: String?)
        case nowhere
    }

    private struct Stored: Codable {
        let build: Int
        let manifest: ClientManifest
    }

    let bundled: ClientManifest
    private(set) var current: ClientManifest
    /// A whole newer set, waiting for the page to load again.
    private(set) var pending: ClientManifest?

    private let bundle: URL
    private let code: URL
    private let media: URL
    private let record: URL
    private let build: Int

    /// - Parameters:
    ///   - bundle: the folder with the set the app was built with.
    ///   - storage: kept by the phone (Application Support).
    ///   - caches: the phone may empty it when it runs out of room.
    init(bundle: URL, storage: URL, caches: URL, build: Int) throws {
        self.bundle = bundle
        self.build = build
        code = storage.appending(path: "code", directoryHint: .isDirectory)
        media = caches.appending(path: "media", directoryHint: .isDirectory)
        record = storage.appending(path: "current.json")
        bundled = try JSONDecoder().decode(ClientManifest.self, from: Data(contentsOf: bundle.appending(path: "client-manifest.json")))
        current = bundled
        let files = FileManager.default
        try files.createDirectory(at: code, withIntermediateDirectories: true)
        try files.createDirectory(at: media, withIntermediateDirectories: true)
        // Everything here can be had from the server again: not for iCloud.
        var folder = storage
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? folder.setResourceValues(values)
        // The last set taken, unless the app itself was updated since (its
        // own set is newer then) or a file of it is gone.
        if let data = try? Data(contentsOf: record), let stored = try? JSONDecoder().decode(Stored.self, from: data), stored.build == build, missingCode(in: stored.manifest).isEmpty {
            current = stored.manifest
        }
    }

    static func onThisPhone() throws -> ClientFiles {
        let files = FileManager.default
        return try ClientFiles(
            bundle: Bundle.main.bundleURL.appending(path: "web", directoryHint: .isDirectory),
            storage: files.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appending(path: "client", directoryHint: .isDirectory),
            caches: files.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appending(path: "client", directoryHint: .isDirectory),
            build: App.build
        )
    }

    /// Where the file of the page's address `path` is.
    func place(of path: String) -> Place {
        let path = path == "/" ? "/index.html" : path
        guard path.hasPrefix("/"), !path.split(separator: "/").contains("..") else { return .nowhere }
        if let hash = current.code[path] {
            return .file(bundled.code[path] == hash ? inBundle(path) : code.appending(path: hash))
        }
        if let hash = current.media[path] {
            let own = inBundle(path)
            if bundled.media[path] == hash, exists(own) { return .file(own) }
            let kept = keptMedia(path, hash)
            return exists(kept) ? .file(kept) : .server(hash: hash)
        }
        // A picture the server's data already names and this set does not
        // know yet: asked for each time, never kept.
        return Self.isMedia(path) ? .server(hash: nil) : .nowhere
    }

    /// Keeps a picture or a sound just fetched. False when it is not the one
    /// the set names (a deployment going on).
    @discardableResult
    func keepMedia(_ data: Data, path: String, hash: String) -> URL? {
        guard Self.hash(of: data).hasPrefix(hash) else { return nil }
        let file = keptMedia(path, hash)
        guard (try? data.write(to: file, options: .atomic)) != nil else { return nil }
        return file
    }

    // MARK: A newer set

    /// The code files of a set that are not on the phone.
    func missingCode(in manifest: ClientManifest) -> [(path: String, hash: String)] {
        manifest.code.compactMap { path, hash in
            if bundled.code[path] == hash || exists(code.appending(path: hash)) { return nil }
            return (path, hash)
        }
    }

    enum Refusal: Error { case wrongHash(String), incomplete }

    /// Keeps a code file of a newer set, only with the hash the set names.
    func keepCode(_ data: Data, path: String, hash: String) throws {
        guard Self.hash(of: data) == hash else { throw Refusal.wrongHash(path) }
        try data.write(to: code.appending(path: hash), options: .atomic)
    }

    /// The set is whole: the page's next load runs it.
    func wait(for manifest: ClientManifest) throws {
        guard missingCode(in: manifest).isEmpty else { throw Refusal.incomplete }
        pending = manifest
    }

    /// Switches to the waiting set, as the page begins to load.
    func switchToPending() {
        guard let next = pending else { return }
        pending = nil
        current = next
        if let data = try? JSONEncoder().encode(Stored(build: build, manifest: next)) { try? data.write(to: record, options: .atomic) }
        removeOld(code, keeping: Set(next.code.values))
        removeOld(media, keeping: Set(next.media.values))
    }

    // MARK: Files

    private func inBundle(_ path: String) -> URL { bundle.appending(path: String(path.dropFirst())) }
    private func keptMedia(_ path: String, _ hash: String) -> URL { media.appending(path: "\(hash).\((path as NSString).pathExtension)") }
    private func exists(_ file: URL) -> Bool { FileManager.default.fileExists(atPath: file.path) }

    private func removeOld(_ folder: URL, keeping names: Set<String>) {
        Task.detached(priority: .background) {
            let files = FileManager.default
            for file in (try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where !names.contains(file.deletingPathExtension().lastPathComponent) {
                try? files.removeItem(at: file)
            }
        }
    }

    static func isMedia(_ path: String) -> Bool { ["/art/", "/audio/", "/video/"].contains { path.hasPrefix($0) } }

    static func hash(of data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }
}
