import XCTest

/// Where the memory goes on a new player's first screens. Only by hand
/// (ios.yml, a row with the part "pamiec"): the narrator's introduction with
/// the first exploration, twice, then the same screens without him. At each
/// step the page's layers (Probe.swift) while the narrator's camera rides and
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
        let end = Date().addingTimeInterval(420)
        var step = 0
        while Date() < end {
            if game.see("return location.hash.startsWith('#/raport/')") as? Bool == true { return }
            let next = game.see("""
                const middle = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width > 0 ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
                return middle(document.querySelector('#sheet[open] .button--system')) ?? middle(document.querySelector('.narrator-choice button'))
                  ?? middle([...document.querySelectorAll('.narrator-actions button:not(.narrator-skip)')].at(-1))
                  ?? middle(document.querySelector('.guide-note:not(.guide-note--hidden) .guide-next')) ?? middle(document.querySelector('.guide-ring'));
                """) as? [Double]
            if let next {
                step += 1
                game.tap((next[0], next[1]))
                game.rest(0.4)
                note(game, "\(name) \(step) ride", memory: false)
            }
            game.rest(2)
            note(game, "\(name) \(step)")
        }
        throw Game.NotThere(description: "narrator nie doprowadził do raportu")
    }

    func testIntroduction() throws {
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("newcomer", timeout: 240).utf8))
        let game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        note(game, "sign-in")
        _ = game.see("""
            document.querySelector('#login-identifier').value = '\(account.login)';
            document.querySelector('#login-password').value = '\(account.password)';
            document.querySelector('#login-form').requestSubmit();
            return true;
            """)
        try game.wait(for: ".narrator[open]")
        for pass in ["first", "second"] {
            note(game, "\(pass) before")
            try introduction(game, pass)
            note(game, "\(pass) report")
            game.rest(10)
            note(game, "\(pass) report after 10 s")
            Host.call("again \(pass == "first" ? "all" : "null")")
            _ = game.see("location.hash = ''; setTimeout(() => location.reload(), 100); return true")
            game.rest(6)
            try game.wait(for: pass == "first" ? ".narrator[open]" : "#view-game:not([hidden])")
        }
        // The same screens and as much tapping, without the narrator.
        game.closeWindows(quiet: 2, atMost: 20)
        for turn in 1...2 {
            for hash in ["#/walka", "#/walka/windfalls", "#/walka/windfalls/windfalls-edge", "#/postac"] {
                game.go(hash)
                for _ in 0..<3 {
                    game.tap((3, 430))
                    game.rest(2)
                }
                note(game, "without \(turn) \(hash)")
            }
        }
    }
}
