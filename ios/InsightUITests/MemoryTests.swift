import XCTest

/// Where the memory goes on a new player's first screens. Only by hand
/// (ios.yml, a row with the part "pamiec"): the screens without the narrator,
/// then his introduction with the first exploration, twice. At each step the page's layers (Probe.swift) while the narrator's camera rides and
/// once it stands, and beside them who holds the Mac's memory (host.mjs).
@MainActor
final class MemoryTests: XCTestCase {
    private struct Account: Decodable { let login: String, password: String }

    override func setUp() async throws {
        continueAfterFailure = false
    }

    /// The time as in the Mac's own notes (host.mjs), hh:mm:ss.
    private func now() -> String { String(ISO8601DateFormatter().string(from: Date()).dropFirst(11).prefix(8)) }

    private func note(_ game: Game, _ name: String, memory: Bool = true) {
        let place = game.see("return location.hash + ' ' + document.documentElement.scrollHeight + ' px, camera ' + (document.getElementById('screen')?.style.transform || 'home') + ', canvas ' + [...document.querySelectorAll('canvas')].map((e) => e.width + '×' + e.height).join(' ')") as? String ?? "?"
        print("▶︎ \(now()) \(name) | \(place) | \(game.layers)")
        if memory { Host.call("memory \(name)") }
    }

    /// The narrator followed to the report, a line for each of his steps.
    private func introduction(_ game: Game, _ name: String) throws {
        var step = 0
        var moved = Date()
        while Date().timeIntervalSince(moved) < 150 {
            if game.see("return location.hash.startsWith('#/raport/')") as? Bool == true { return }
            let next = game.see("""
                const middle = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width > 0 ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
                return middle(document.querySelector('#sheet[open] .button--system')) ?? middle(document.querySelector('.narrator-choice button'))
                  ?? middle([...document.querySelectorAll('.narrator-actions button:not(.narrator-skip)')].at(-1))
                  ?? middle(document.querySelector('.guide-note:not(.guide-note--hidden) .guide-next')) ?? middle(document.querySelector('.guide-ring'));
                """) as? [Double]
            if let next {
                step += 1
                moved = Date()
                game.tap((next[0], next[1]))
                game.rest(0.4)
                note(game, "\(name) \(step) ride", memory: false)
                game.rest(2)
                note(game, "\(name) \(step)")
            } else {
                game.rest(2)
            }
        }
        throw Game.NotThere(description: "narrator nie doprowadził do raportu")
    }

    /// A new character of a new account, in the app started anew.
    private func newcomer(read: Bool = false) throws -> Game {
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("newcomer", timeout: 240).utf8))
        if read { Host.call("again null") }
        let game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        _ = game.see("""
            document.querySelector('#login-identifier').value = '\(account.login)';
            document.querySelector('#login-password').value = '\(account.password)';
            document.querySelector('#login-form').requestSubmit();
            return true;
            """)
        try game.wait(for: read ? "#view-game:not([hidden])" : ".narrator[open]")
        return game
    }

    func testIntroduction() throws {
        Host.call("network on")
        // The same screens and as much tapping, without the narrator.
        let game = try newcomer(read: true)
        game.closeWindows(quiet: 2, atMost: 20)
        for turn in 1...3 {
            for hash in ["#/walka", "#/walka/windfalls", "#/walka/windfalls/windfalls-edge", "#/postac"] {
                game.go(hash)
                for _ in 0..<2 {
                    game.tap((3, 430))
                    game.rest(2)
                }
                note(game, "without \(turn) \(hash)")
            }
        }
        for pass in ["first", "second"] {
            let game = try newcomer()
            note(game, "\(pass) before")
            try introduction(game, pass)
            game.rest(10)
            note(game, "\(pass) report after 10 s")
        }
    }
}
