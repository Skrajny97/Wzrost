import XCTest

/// Where the memory goes on a new player's first screens. Only by hand
/// (ios.yml, a row with the part "pamiec"): the ring around what the narrator
/// points at, as it was and as it is to be, at one place in turns, then the
/// introduction with the first exploration with each of them. At each step
/// the page's layers (Probe.swift) while the narrator's camera rides and once
/// it stands, and beside them who holds the Mac's memory (host.mjs).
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
    private func newcomer() throws -> Game {
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("newcomer", timeout: 240).utf8))
        let game = Game.launch(fresh: true)
        try game.wait(for: "#view-auth")
        _ = game.see("""
            document.querySelector('#login-identifier').value = '\(account.login)';
            document.querySelector('#login-password').value = '\(account.password)';
            document.querySelector('#login-form').requestSubmit();
            return true;
            """)
        try game.wait(for: ".narrator[open]")
        return game
    }

    /// The narrator's ring as it was and as it is to be, on the same page.
    private enum Ring: String, CaseIterable { case old, new, none }
    private func wear(_ ring: Ring, _ game: Game) {
        let css = switch ring {
        case .old: ""
        case .new: Self.newRing
        case .none: ".guide-ring { animation: none !important; }"
        }
        let seen = game.see("""
            const own = new CSSStyleSheet(); own.replaceSync(`\(css)`); document.adoptedStyleSheets = [own];
            const e = document.querySelector('.guide-ring'); return e ? getComputedStyle(e).animationName + ' ' + getComputedStyle(e, '::before').animationName : 'no ring yet';
            """) as? String ?? "?"
        print("▶︎ \(now()) ring \(ring.rawValue): \(seen)")
    }

    func testIntroduction() throws {
        Host.call("network on")
        // At one pointer, the rings in turns.
        var game = try newcomer()
        while !game.shows(".guide-ring") {
            _ = game.see("(document.querySelector('.narrator-choice button') ?? [...document.querySelectorAll('.narrator-actions button:not(.narrator-skip)')].at(-1))?.click(); return true")
            game.rest(2)
        }
        game.rest(5)
        for turn in 1...2 {
            for ring in Ring.allCases {
                wear(ring, game)
                game.rest(3)
                note(game, "pointer \(turn) \(ring.rawValue) from")
                game.rest(25)
                note(game, "pointer \(turn) \(ring.rawValue) to")
            }
        }
        // The whole introduction with each.
        for ring in [Ring.new, .old] {
            game = try newcomer()
            wear(ring, game)
            note(game, "\(ring.rawValue) before")
            try introduction(game, ring.rawValue)
            game.rest(10)
            note(game, "\(ring.rawValue) report after 10 s")
        }
    }

    private static let newRing = """
        .guide-ring::before,
        .guide-ring::after {
          content: '';
          position: absolute;
          inset: -6px;
          border-radius: 12px;
          box-shadow: 0 0 0 1.5px rgba(217, 180, 90, 0.21), 0 0 26px rgba(217, 180, 90, 0.12);
          opacity: 0;
          animation: guide-glow-half 1.6s infinite;
        }

        .guide-ring::after {
          box-shadow: 0 0 0 3px rgba(217, 180, 90, 0.16), 0 0 25px rgba(217, 180, 90, 0.27);
          animation-name: guide-glow-full;
        }

        @keyframes guide-glow-half {
          0%,
          50%,
          100% {
            opacity: 0;
            animation-timing-function: cubic-bezier(0.42, 0, 0.71, 0.5);
          }

          25%,
          75% {
            opacity: 1;
            animation-timing-function: cubic-bezier(0.29, 0.5, 0.58, 1);
          }
        }

        @keyframes guide-glow-full {
          0%,
          25% {
            opacity: 0;
            animation-timing-function: cubic-bezier(0.29, 0.5, 0.58, 1);
          }

          50% {
            opacity: 1;
            animation-timing-function: cubic-bezier(0.42, 0, 0.71, 0.5);
          }

          75%,
          100% {
            opacity: 0;
          }
        }
        .guide-ring {
          animation: none !important;
        }
        """
}
