import XCTest

/// How long the app starts, how much memory it takes and how the fight runs,
/// in the simulator, on the account the film was made with (it is still
/// signed in). The Mac under it has no phone's graphics, so the numbers only
/// compare one build with another and say nothing of a real iPhone.
@MainActor
final class MeasureTests: XCTestCase {
    /// The frames of some seconds: how many, how long the slow ones.
    private func frames(_ game: Game, seconds: Int) -> String {
        let seen = game.see("""
            const times = [];
            await new Promise((resolve) => {
              let last = 0;
              const end = performance.now() + \(seconds * 1000);
              const frame = (now) => { if (last) times.push(now - last); last = now; if (now < end) requestAnimationFrame(frame); else resolve(); };
              requestAnimationFrame(frame);
            });
            times.sort((a, b) => a - b);
            const at = (share) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))]);
            return `${(times.length / \(seconds)).toFixed(0)} na sekundę, środkowa ${at(0.5)} ms, co dwudziesta powyżej ${at(0.95)} ms, najdłuższa ${at(1)} ms, powyżej 50 ms: ${times.filter((time) => time > 50).length}`;
            """) as? String
        return seen ?? "?"
    }

    func testNumbers() throws {
        Host.call("network on")
        // Three starts; the app writes when what came (Probe.swift).
        var game = Game.launch()
        for _ in 0..<3 {
            try game.wait(for: "#view-game:not([hidden]), #view-auth:not([hidden])", seconds: 60)
            game.rest(3)
            game.app.terminate()
            game.rest(1)
            game = Game.launch()
        }
        try game.wait(for: "#view-game:not([hidden])", seconds: 60)
        game.closeWindows(quiet: 2, atMost: 20)
        Host.call("measure start")
        for (name, hash) in [("walka", "#/walki"), ("postac", "#/postac"), ("oboz", "#/oboz"), ("osada", "#/osada"), ("dziennik", "#/dziennik")] {
            game.go(hash)
            game.rest(3)
            Host.call("measure \(name)")
            print("▶︎ \(name): \(game.layers)")
        }
        print("▶︎ frames, a screen at rest: \(frames(game, seconds: 4))")
        // The last report, its fight.
        try game.tap("a[href^='#/raport/']")
        try game.wait(for: ".arena", seconds: 20)
        _ = game.see("document.querySelector('.arena').scrollIntoView({ block: 'center' }); return true")
        print("▶︎ frames, a fight: \(frames(game, seconds: 8))")
        print("▶︎ walka w raporcie: \(game.layers)")
        Host.call("measure fight")
    }
}
