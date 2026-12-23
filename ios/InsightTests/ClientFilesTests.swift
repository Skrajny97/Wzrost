import XCTest

@testable import Insight

/// The page's files on the phone and the switch to a newer set.
@MainActor
final class ClientFilesTests: XCTestCase {
    private var folder: URL!

    override func setUp() async throws {
        folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try put("/index.html", "old page")
        try put("/app.js", "old code")
        try put("/art/a.png", "old picture")
        try manifest(version: "1", code: ["/index.html": "old page", "/app.js": "old code"], media: ["/art/a.png": "old picture", "/art/b.png": "far picture"]).write(to: web.appending(path: "client-manifest.json"))
    }

    override func tearDown() async throws {
        try? FileManager.default.removeItem(at: folder)
    }

    private var web: URL { folder.appending(path: "web") }

    private func put(_ path: String, _ text: String) throws {
        let file = web.appending(path: String(path.dropFirst()))
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(text.utf8).write(to: file)
    }

    private func manifest(version: String, minAppBuild: Int = 1, code: [String: String], media: [String: String] = [:]) throws -> Data {
        try JSONEncoder().encode(
            ClientManifest(version: version, minAppBuild: minAppBuild, code: code.mapValues { ClientFiles.hash(of: Data($0.utf8)) }, media: media.mapValues { String(ClientFiles.hash(of: Data($0.utf8)).prefix(16)) })
        )
    }

    private func files(build: Int = 1) throws -> ClientFiles {
        try ClientFiles(bundle: web, storage: folder.appending(path: "storage"), caches: folder.appending(path: "caches"), build: build)
    }

    private func updater(_ files: ClientFiles, version: String = "2", server: [String: Data]) -> ClientUpdater {
        ClientUpdater(files: files, build: 1, serverVersion: { version }) { path in
            guard let data = server[path] else { throw GameServer.Refusal.answer(404) }
            return data
        }
    }

    private func text(_ files: ClientFiles, _ path: String) throws -> String {
        guard case .file(let file) = files.place(of: path) else { return "none" }
        return String(decoding: try Data(contentsOf: file), as: UTF8.self)
    }

    func testPlaces() throws {
        let files = try files()
        XCTAssertEqual(try text(files, "/"), "old page")
        XCTAssertEqual(try text(files, "/art/a.png"), "old picture")
        XCTAssertEqual(files.place(of: "/art/b.png"), .server(hash: String(ClientFiles.hash(of: Data("far picture".utf8)).prefix(16))))
        XCTAssertEqual(files.place(of: "/art/new.png"), .server(hash: nil))
        XCTAssertEqual(files.place(of: "/regulamin"), .nowhere)
        XCTAssertEqual(files.place(of: "/art/../client-manifest.json"), .nowhere)
        XCTAssertNil(files.keepMedia(Data("other".utf8), path: "/art/b.png", hash: "0011223344556677"))
        XCTAssertNotNil(files.keepMedia(Data("far picture".utf8), path: "/art/b.png", hash: String(ClientFiles.hash(of: Data("far picture".utf8)).prefix(16))))
        XCTAssertEqual(try text(files, "/art/b.png"), "far picture")
    }

    func testNewerSetWaitsForThePageThenStays() async throws {
        let files = try files()
        let server = ["/ios/client-manifest.json": try manifest(version: "2", code: ["/index.html": "old page", "/app.js": "new code"], media: ["/art/a.png": "new picture"]), "/ios/app.js": Data("new code".utf8)]
        let outcome = await updater(files, server: server).check()
        XCTAssertEqual(outcome, .ready)
        // The page that runs keeps its own set.
        XCTAssertEqual(try text(files, "/app.js"), "old code")
        files.switchToPending()
        XCTAssertEqual(try text(files, "/app.js"), "new code")
        XCTAssertEqual(try text(files, "/index.html"), "old page")
        // A picture that changed is fetched, not taken from the app.
        guard case .server = files.place(of: "/art/a.png") else { return XCTFail("the old picture was taken") }
        // Another start of the app goes on with it; an app updated since
        // begins from its own set.
        XCTAssertEqual(try self.files().current.version, "2")
        XCTAssertEqual(try self.files(build: 2).current.version, "1")
    }

    func testBrokenFileChangesNothing() async throws {
        let files = try files()
        let server = ["/ios/client-manifest.json": try manifest(version: "2", code: ["/index.html": "old page", "/app.js": "new code"]), "/ios/app.js": Data("half of new".utf8)]
        let outcome = await updater(files, server: server).check()
        XCTAssertEqual(outcome, .failed)
        XCTAssertNil(files.pending)
        files.switchToPending()
        XCTAssertEqual(files.current.version, "1")
        XCTAssertEqual(try text(files, "/app.js"), "old code")
    }

    func testMissingFileOfAKeptSetFallsBackToTheAppsOwn() async throws {
        let files = try files()
        let server = ["/ios/client-manifest.json": try manifest(version: "2", code: ["/app.js": "new code"]), "/ios/app.js": Data("new code".utf8)]
        _ = await updater(files, server: server).check()
        files.switchToPending()
        try FileManager.default.removeItem(at: folder.appending(path: "storage/code/\(ClientFiles.hash(of: Data("new code".utf8)))"))
        XCTAssertEqual(try self.files().current.version, "1")
    }

    func testOutcomes() async throws {
        let files = try files()
        let same = await updater(files, version: "1", server: [:]).check()
        XCTAssertEqual(same, .current)
        // The server does not have the list yet.
        let none = await updater(files, server: [:]).check()
        XCTAssertEqual(none, .failed)
        let newApp = await updater(files, server: ["/ios/client-manifest.json": try manifest(version: "2", minAppBuild: 9, code: [:])]).check()
        XCTAssertEqual(newApp, .appTooOld)
        let offline = await ClientUpdater(files: files, build: 1, serverVersion: { throw URLError(.notConnectedToInternet) }, fetch: { _ in Data() }).check()
        XCTAssertEqual(offline, .offline)
        XCTAssertEqual(files.current.version, "1")
    }
}
