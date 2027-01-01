import XCTest

/// Only by hand (ios-bar.yml): where Safari leaves what a page fixes to the
/// screen once the keyboard has gone. On a page laid out as the game's, of
/// tools/ios-bar-check.mjs, which keeps the pictures and what the page knows.
@MainActor
final class BarTests: XCTestCase {
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    private var flow = ""

    override func setUp() async throws { continueAfterFailure = true }

    private func rest(_ seconds: Double) { Thread.sleep(forTimeInterval: seconds) }
    private func shot(_ name: String) { Host.call("shot \(flow)-\(name)") }
    private func at(_ x: Double, _ y: Double) -> XCUICoordinate { safari.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }

    private func open(_ fix: String, _ name: String) {
        flow = (fix.isEmpty ? "bez" : fix) + "-" + name
        Host.call("mark \(flow)")
        safari.open(URL(string: "http://localhost:8099/?fix=\(fix)&n=\(name)\(Int.random(in: 0...9999))")!)
        _ = safari.webViews.buttons[name == "logowanie" ? "Wyślij" : "Czat"].firstMatch.waitForExistence(timeout: 120)
        rest(1.5)
        // A tip of the newer Safari lies over its bar at the first page.
        let tip = safari.otherElements["TipView"].buttons.firstMatch
        if tip.exists { tip.tap() }
    }

    @discardableResult
    private func press(_ name: String) -> Bool {
        let button = safari.webViews.buttons[name].firstMatch
        guard button.waitForExistence(timeout: 20) else { print("▶︎ brak przycisku \(name)"); return false }
        button.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        return true
    }

    private func write(_ label: String) {
        let field = safari.webViews.textFields[label].firstMatch
        guard field.waitForExistence(timeout: 20) else { print("▶︎ brak pola \(label)"); return }
        for _ in 0..<4 {
            field.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.5)).tap()
            rest(1.5)
            if safari.keyboards.firstMatch.exists { break }
        }
        safari.typeText("abc")
        rest(0.7)
        shot("1-klawiatura")
    }

    private func drag(from: Double, to: Double, fast: Bool = false) {
        at(0.6, from).press(forDuration: 0.02, thenDragTo: at(0.6, to), withVelocity: fast ? .fast : .init(600), thenHoldForDuration: 0)
    }

    /// After the keyboard: at rest, then down the page, up it and to its top.
    private func look() {
        rest(1.5)
        shot("2-po")
        drag(from: 0.7, to: 0.3)
        rest(1)
        shot("3-w-dol")
        drag(from: 0.7, to: 0.2, fast: true)
        rest(1.5)
        shot("4-w-dol-szybko")
        drag(from: 0.35, to: 0.6)
        rest(1)
        shot("5-w-gore")
    }

    private func closeKeyboard() {
        let bar = safari.toolbars.buttons
        for name in ["Done", "Gotowe", "selected"] where safari.buttons[name].firstMatch.exists && safari.buttons[name].firstMatch.isHittable { safari.buttons[name].firstMatch.tap(); return }
        let last = bar.element(boundBy: max(0, bar.count - 1))
        if last.exists, last.isHittable { last.tap() } else { print("▶︎ brak „Gotowe”") }
    }

    /// The ways a player writes and then goes on, each on a page opened anew.
    private func flows(_ fix: String) -> [(String, () -> Void)] {
        let window = { self.press("Czat"); self.rest(1); self.write("Wiadomość") }
        let down = { self.drag(from: 0.7, to: 0.4); self.rest(1) }
        return [
            // The sign-in: the game comes with the keyboard still up.
            ("logowanie", { self.write("Hasło"); self.safari.typeText("\n") }),
            // The Czat left by the bar at the bottom with the keyboard up, and after „Gotowe”.
            ("czat-postac", { self.press("Rozmowa"); self.rest(1.5); self.write("Napisz"); self.press("Postać") }),
            ("czat-gotowe-postac", { self.press("Rozmowa"); self.rest(1.5); self.write("Napisz"); self.safari.typeText("\n"); self.rest(1); self.closeKeyboard(); self.rest(0.3); self.press("Postać") }),
            // A window closed with the keyboard up (the gift code's closes itself once sent), and after „Gotowe”.
            ("okno-zamknij", { window(); self.press("Zamknij") }),
            ("okno-gotowe", { window(); self.closeKeyboard(); self.rest(1); self.press("Zamknij") }),
            ("okno-wyslij", { window(); self.safari.typeText("\n"); self.rest(1); self.press("Zamknij") }),
            // A field of the page itself, which goes as it is sent, or is left.
            ("strona-wyslij", { down(); self.write("Pole"); self.safari.typeText("\n") }),
            ("strona-gotowe", { down(); self.write("Pole"); self.closeKeyboard() }),
            ("strona-przewin", { self.write("Pole"); self.drag(from: 0.45, to: 0.2); self.rest(1); self.shot("1b-przewiniete"); self.closeKeyboard() }),
        ]
    }

    /// WAY: how the page puts itself right (tools/ios-bar-check.mjs), none
    /// without it; FLOWS: only these of them.
    func testTheBar() {
        let asked = ProcessInfo.processInfo.environment
        let fix = asked["WAY"] ?? ""
        let only = (asked["FLOWS"] ?? "").split(separator: " ").map(String.init)
        safari.launch()
        for (name, go) in flows(fix) where only.isEmpty || only.contains(name) {
            open(fix, name)
            go()
            look()
        }
    }
}
