import XCTest

/// Only by hand (ios.yml, a row with the part "arkusze"): pictures of all
/// that moves by sheets of frames, in the app, to see that each is whole:
/// the character on foot and on each mount on a trip, the long flight and
/// walks among them, and its works (ios/ci/scenes.mjs).
@MainActor
final class SheetsTests: XCTestCase {
    private struct Account: Decodable { let login: String, password: String }

    override func setUp() async throws { continueAfterFailure = false }

    func testSheets() throws {
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("seed", timeout: 240).utf8))
        let game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        _ = game.see("""
            document.querySelector('#login-identifier').value = '\(account.login)';
            document.querySelector('#login-password').value = '\(account.password)';
            document.querySelector('#login-form').requestSubmit();
            return true;
            """)
        try game.wait(for: "#view-game:not([hidden])")
        for name in Host.call("scene").split(separator: " ") {
            let hash = Host.call("scene \(name)")
            _ = game.see("location.hash = '\(hash)'; setTimeout(() => location.reload(), 50); return true")
            game.rest(4)
            try game.wait(for: "#view-game:not([hidden])")
            try game.wait("the scene \(name)") { game.see("return Boolean(document.querySelector('.scene-walk, .scene-stage'))") as? Bool == true }
            game.closeWindows(quiet: 1.5, atMost: 12)
            _ = game.see("document.querySelector('.scene-walk, .scene-stage').scrollIntoView({ block: 'center' }); return true")
            game.rest(2)
            // What the scene asks for, by its addresses.
            let sheets = game.see("return [...new Set(performance.getEntriesByType('resource').map((one) => one.name.split('/art/')[1]).filter((one) => one?.includes('?')))].join(' ')") as? String ?? "?"
            print("▶︎ \(name): \(sheets.prefix(300))")
            Host.call("shot arkusz-\(name)")
        }
    }
}
