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

    private var began = Date()
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() async throws {
        continueAfterFailure = false
    }

    override func tearDown() async throws {
        Host.call("stop")
        Host.call("network on")
    }

    private func scene(_ name: String, _ body: () throws -> Void) throws {
        print("▶︎ \(name) \(Int(Date().timeIntervalSince(began)))")
        do { try body() } catch {
            shot("failed")
            Host.call("health \(name)")
            throw error
        }
    }

    private func shot(_ name: String) { Host.call("shot film-\(name)") }

    private func tapIcon(_ game: Game) throws {
        let icon = home.icons["Insight RPG"]
        for _ in 0..<4 where !(icon.exists && icon.isHittable) {
            home.swipeLeft()
            game.rest(0.6)
        }
        guard icon.waitForExistence(timeout: 5) else { throw Game.NotThere(description: "ikona na ekranie głównym") }
        icon.tap()
        _ = game.app.wait(for: .runningForeground, timeout: 20)
    }

    func testFilm() throws {
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("seed", timeout: 240).utf8))

        // Once before the film, the same screens, so their pictures are on the
        // phone already, as for anyone who has played before; then signed out.
        // The app also learns where the game is, for a start from its icon.
        var game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        _ = game.see("""
            document.querySelector('#login-identifier').value = '\(account.login)';
            document.querySelector('#login-password').value = '\(account.password)';
            document.querySelector('#login-form').requestSubmit();
            return true;
            """)
        try game.wait(for: "#view-game:not([hidden])")
        for hash in ["#/postac", "#/oboz", "#/osada", "#/czat", "#/sklep", "#/walka"] {
            game.go(hash)
            game.rest(4)
        }
        game.app.terminate()
        game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        game.app.terminate()
        XCUIDevice.shared.press(.home)
        game.rest(1)
        for _ in 0..<4 where !home.icons["Insight RPG"].isHittable { home.swipeLeft() }
        game.rest(1)

        Host.call("record insight")
        began = Date()
        try scene("icon") {
            game.rest(1)
            shot("01-ikona")
            try tapIcon(game)
            try game.wait(for: "#view-auth")
            game.rest(1)
            shot("02-logowanie")
        }
        try scene("sign-in") {
            try game.type(account.login, into: "#login-identifier")
            try game.type(account.password, into: "#login-password")
            game.app.typeText("\n")
            // A Mac that stands still breaks the connection at times: then
            // once more, as the page itself asks for.
            for _ in 0..<4 where (try? game.wait(for: "#view-game:not([hidden])", seconds: 45)) == nil {
                game.hideKeyboard()
                if game.shows("#login-form button[type=submit]") { try? game.tap("#login-form button[type=submit]", seconds: 10) }
            }
            try game.wait(for: "#view-game:not([hidden])")
            game.rest(1.5)
            game.closeWindows(quiet: 1)
        }
        try scene("report") {
            game.rest(1)
            try game.tap("[data-guide=claim]", toSee: "[data-guide=report-summary]")
            game.rest(1.5)
            try game.openFight()
            game.rest(3)
            shot("03-walka")
            game.rest(4)
        }
        try scene("character") {
            try game.tap("#nav-main [data-tab=postac]")
            game.rest(2)
            shot("04-postac")
            game.scroll()
            game.rest(1)
        }
        try scene("camp") {
            try game.tap(".topbar .camp-button, #nav-main [data-tab=oboz]")
            game.rest(2.5)
            shot("05-oboz")
        }
        try scene("settlement") {
            try game.tap("#nav-main [data-tab=osada], #nav-character [data-tab=back]")
            game.rest(2.5)
            shot("06-osada")
        }
        try scene("chat") {
            game.go("#/czat")
            game.rest(1.5)
            try game.type("Hej, jestem na iPhonie!", into: ".chat-form input[type=text], .chat-form textarea, .chat-form input:not([type])")
            game.rest(0.5)
            shot("07-czat")
            try game.tap(".chat-send")
            game.rest(1.5)
        }
        try scene("shop") {
            game.hideKeyboard()
            try game.tap(".topbar .system-shop")
            game.rest(2)
            shot("08-sklep")
            game.scroll()
            game.rest(1)
        }
        try scene("notifications") {
            try game.tap(".settings-button")
            try game.tap(".status-row--push .toggle")
            let allow = home.alerts.buttons.element(boundBy: 1)
            if allow.waitForExistence(timeout: 5) {
                game.rest(0.8)
                shot("09-zgoda")
                allow.tap()
            }
            game.rest(1.5)
            XCUIDevice.shared.press(.home)
            game.rest(1)
            Host.call("push #/oboz Pełny magazyn | Tartak: produkcja stoi do zebrania.")
            let banner = home.otherElements.descendants(matching: .any)["NotificationShortLookView"]
            if banner.waitForExistence(timeout: 8) {
                game.rest(1)
                shot("10-powiadomienie")
                banner.tap()
            }
            game.rest(3)
        }
        try scene("no network") {
            game.app.terminate()
            Host.call("network off")
            game.rest(0.5)
            try tapIcon(game)
            game.rest(3)
            shot("11-bez-sieci")
            Host.call("network on")
            game.app.buttons.firstMatch.tap()
            try game.wait(for: "#view-game:not([hidden])")
            game.rest(2.5)
        }
        Host.call("stop")
    }
}
