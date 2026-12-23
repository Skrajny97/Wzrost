import XCTest

/// A new player's way through the app, in the simulator, against the game
/// running beside it (.github/workflows/ios.yml): the sign-up, the
/// narrator's introduction with the first exploration and its report, and the
/// Sklep Systemu. The chat, a notification and the phone without a network
/// are in the film (FilmTests), with an account that has them open.
@MainActor
final class JourneyTests: XCTestCase {
    override func setUp() async throws {
        continueAfterFailure = false
    }

    private func step(_ name: String, _ body: () throws -> Void) throws {
        let picture = name.lowercased().replacing(" ", with: "-")
        print("▶︎ \(name)")
        do { try body() } catch {
            Host.call("shot \(picture)-failed")
            Host.call("health \(picture)")
            throw error
        }
        Host.call("shot \(picture)")
    }

    func testNewPlayer() throws {
        Host.call("network on")
        let game = Game.launch(fresh: true)
        // Made up for this run; never printed.
        let login = "nowy\(Int(Date().timeIntervalSince1970) % 1_000_000)"
        let password = UUID().uuidString.lowercased().prefix(12)

        try step("01 start") { try game.wait(for: "#view-auth") }
        try step("02 new account") {
            try game.tap("[data-auth-mode=register]")
            try game.type(login, into: "#register-login")
            try game.type("\(login)@insight.test", into: "#register-email")
            try game.type(String(password), into: "#register-password")
            game.hideKeyboard()
            try game.tap("label[for=register-adult]")
            try game.tap("#register-form button[type=submit]", toSee: "#view-confirm:not([hidden]), #view-create:not([hidden])")
        }
        try step("03 mail confirmed") {
            Host.call("confirm-email")
            // As a player does: out to the mail and back.
            _ = game.see("window.__seen = []; document.addEventListener('visibilitychange', () => window.__seen.push(document.visibilityState)); return 1")
            XCUIDevice.shared.press(.home)
            game.rest(3)
            game.app.activate()
            game.rest(5)
            print("▶︎ back from the mail: \(game.see("return JSON.stringify([document.visibilityState, window.__seen, document.querySelector('#confirm-panel')?.closest('[hidden]') ? 'gone on by itself' : 'waits'])") ?? "nothing")")
            if game.shows("#confirm-panel .button--system") { try game.tap("#confirm-panel .button--system") }
            try game.wait(for: "#view-create:not([hidden]) .class-card")
        }
        try step("04 character") {
            try game.tap("[data-look=female]")
            try game.tap(".class-card[data-class-id=archer]")
            try game.type("Wierzba", into: "#character-name")
            game.hideKeyboard()
            try game.tap("#create-screen button[type=submit]", toSee: ".narrator[open]")
            game.rest(2)
        }
        try step("05 introduction") { try followNarrator(game, until: "/EKSPLORACJA/i.test(document.querySelector('#topbar').innerText)") }
        try step("06 first exploration") { try followNarrator(game, until: "location.hash.startsWith('#/raport/')") }
        try step("07 report") {
            game.rest(3)
            _ = game.see("document.querySelector('.guide-skip, .narrator-skip')?.click(); return true")
        }
        try step("08 shop") {
            game.go("#/sklep")
            game.rest(4)
        }
    }

    /// A character from before the points were given by hand: the window it
    /// has to go through before anything else, which nothing closes.
    func testPointsAnew() throws {
        struct Account: Decodable { let login: String, password: String }
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("seed old", timeout: 240).utf8))
        let game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        _ = game.see("""
            document.querySelector('#login-identifier').value = '\(account.login)';
            document.querySelector('#login-password').value = '\(account.password)';
            document.querySelector('#login-form').requestSubmit();
            return true;
            """)
        try step("09 points anew") {
            try game.wait(for: ".sheet--forced .points-choice--main")
            game.rest(2)
        }
        try step("10 points by hand") {
            try game.tap(".points-choice:not(.points-choice--main)", toSee: ".sheet--points .points-stat")
            game.rest(2)
        }
        try step("11 points by the class") {
            try game.tap(".points-forced-top > .button", toSee: ".points-choice--main")
            try game.tap(".points-choice--main")
            try game.wait("the window closed") { !game.shows(".sheet--forced") }
            game.rest(3)
        }
    }

    /// What the narrator points at, tapped as he asks, until the page is where
    /// it should be (tools/first-steps.cjs does the same in a browser).
    /// The machine stands still for a minute and a half at times, so he is
    /// given minutes, not a number of taps.
    private func followNarrator(_ game: Game, until there: String) throws {
        let end = Date().addingTimeInterval(240)
        while Date() < end {
            if game.see("return Boolean(\(there))") as? Bool == true { return }
            let next = game.see("""
                const middle = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width > 0 ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
                return middle(document.querySelector('#sheet[open] .button--system')) ?? middle(document.querySelector('.narrator-choice button'))
                  ?? middle([...document.querySelectorAll('.narrator-actions button:not(.narrator-skip)')].at(-1))
                  ?? middle(document.querySelector('.guide-note:not(.guide-note--hidden) .guide-next')) ?? middle(document.querySelector('.guide-ring'));
                """) as? [Double]
            if let next { game.tap((next[0], next[1])) }
            game.rest(1.3)
        }
        throw Game.NotThere(description: "narrator nie doprowadził: \(there)")
    }
}
