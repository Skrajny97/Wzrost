import XCTest

/// The film for the author: the app opened from its icon, the sign-in and a
/// walk through the game, a notification and the phone without a network, on
/// an account in the middle of the game (ios/ci/seed.mjs). The Mac films the
/// screen (ios/ci/host.mjs).
@MainActor
final class FilmTests: XCTestCase {
    private struct Account: Decodable {
        let login: String
        let password: String
    }

    override func setUp() async throws {
        continueAfterFailure = false
    }

    func testFilm() throws {
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("seed", timeout: 180).utf8))

        // Once before the film: the app installed, its pictures fetched.
        var game = Game.launch()
        try game.wait(for: "#view-auth", seconds: 60)
        game.app.terminate()

        let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        XCUIDevice.shared.press(.home)
        game.rest(2)
        Host.call("record insight")
        game.rest(1.5)
        _ = home
        game = Game.launch()
        try game.wait(for: "#view-auth", seconds: 60)
        game.rest(1.5)
        try game.type(account.login, into: "#login-identifier")
        try game.type(account.password, into: "#login-password")
        try game.tap("#login-form button[type=submit]")
        try game.wait(for: "#view-game:not([hidden])", seconds: 30)
        game.closeWindows()
        for (name, hash) in [("walka", "#/walki"), ("postac", "#/postac"), ("oboz", "#/oboz"), ("osada", "#/osada"), ("czat", "#/czat"), ("sklep", "#/sklep")] {
            game.go(hash)
            game.rest(2.5)
            Host.call("shot film-\(name)")
        }
        Host.call("stop")
    }
}
