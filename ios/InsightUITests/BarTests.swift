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

    /// The phone's home screen for some seconds, its search written in if `typing`, and Safari again.
    private func away(typing: Bool = false) {
        XCUIDevice.shared.press(.home)
        rest(2)
        if typing {
            let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            home.swipeDown()
            rest(1.5)
            if home.keyboards.firstMatch.exists { home.typeText("abc") }
            rest(1)
            XCUIDevice.shared.press(.home)
            rest(1)
        }
        safari.activate()
        rest(2)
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
            // Another app and back with the keyboard up: as it is, and the field left then.
            ("tlo", { window(); self.away(); self.shot("1c-po-powrocie") }),
            ("tlo-zamknij", { window(); self.away(); self.press("Zamknij") }),
            ("tlo-czat-postac", { self.press("Rozmowa"); self.rest(1.5); self.write("Napisz"); self.away(); self.shot("1c-po-powrocie"); self.press("Postać") }),
            ("tlo-gotowe", { down(); self.write("Pole"); self.away(); self.closeKeyboard() }),
            // The window closed in the very moment the app goes.
            ("tlo-w-trakcie", { window(); self.press("Zamknij"); XCUIDevice.shared.press(.home); self.rest(3); self.safari.activate(); self.rest(1.5) }),
            // Words typed in another app meanwhile.
            ("tlo-pisanie", { window(); self.away(typing: true); self.shot("1c-po-powrocie"); self.press("Zamknij") }),
            // With the game's repair told that nobody writes: the bar behind the keyboard, and a tap that sends it away.
            ("na-niby", { down(); self.write("Pole"); self.rest(1.5); self.shot("1d-za-klawiatura"); self.at(0.5, 0.25).tap(); self.rest(1.5); self.shot("1e-po-stuknieciu") }),
            // A field without a keyboard asked for in a tap: what the phone makes of it.
            ("pole-bez-klawiatury", { self.press("Od razu"); self.shot("1f-od-razu"); self.rest(2); self.press("Po chwili"); self.shot("1g-po-chwili"); self.rest(2) }),
            // The sign-in: the game comes with the keyboard still up.
            ("logowanie", { self.write("Hasło"); self.safari.typeText("\n") }),
            // The Czat left by the bar at the bottom with the keyboard up, and after „Gotowe”.
            ("czat-postac", { self.press("Rozmowa"); self.rest(1.5); self.write("Napisz"); self.press("Postać") }),
            // The same twice, and from the top of the page.
            ("czat-postac-dwa", { self.press("Rozmowa"); self.rest(1.5); self.write("Napisz"); self.press("Postać"); self.rest(1); self.press("Rozmowa"); self.rest(1.5); self.write("Napisz"); self.press("Postać") }),
            // A window closed with the keyboard up and the screen changed at once.
            ("okno-zamknij-nowy", { window(); self.press("Zamknij"); self.press("Rozmowa"); self.press("Postać") }),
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

    // MARK: The game itself

    private struct Account: Decodable { let login: String, password: String }

    /// Only by hand (ios.yml, the part "pasek"): the game in Safari, signed in, and the
    /// bar at the bottom after what a player does: scrolls, writes, closes windows.
    func testInTheGame() throws {
        flow = "gra"
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("seed", timeout: 240).utf8))
        safari.launch()
        safari.open(URL(string: "https://127.0.0.1:8788/")!)
        let login = safari.webViews.textFields.firstMatch
        XCTAssertTrue(login.waitForExistence(timeout: 180), "the login in Safari")
        rest(3)
        focus(login); login.typeText(account.login)
        closeKeyboard(); rest(2)
        let password = safari.webViews.secureTextFields.firstMatch
        focus(password); password.typeText(account.password + "\n")
        rest(8)
        for word in ["Nie teraz", "Nigdy na tej stronie", "Not Now"] where safari.buttons[word].firstMatch.exists { safari.buttons[word].firstMatch.tap() }
        shot("01-po-logowaniu")
        for (index, hash) in ["#/postac", "#/oboz", "#/osada", "#/czat", "#/ustawienia"].enumerated() {
            // The first by its own address, so that the page is loaded with it.
            safari.open(URL(string: "https://127.0.0.1:8788/?n=\(index)\(hash)")!)
            rest(7)
            closeWindow()
            let name = "1\(index)-" + hash.filter(\.isLetter)
            shot("\(name)-a")
            for turn in 1...3 {
                drag(from: 0.75, to: 0.35, fast: turn == 3)
                shot("\(name)-b\(turn)")
            }
            rest(1.5); shot("\(name)-c")
            for turn in 1...3 {
                drag(from: 0.35, to: 0.7, fast: turn == 3)
                shot("\(name)-d\(turn)")
            }
            rest(1.5); shot("\(name)-e")
        }
        // The gift code: written in its window, which closes once it is taken, and then around.
        safari.open(URL(string: "https://127.0.0.1:8788/?n=30#/ustawienia")!)
        rest(7); closeWindow()
        for _ in 0..<6 where !(safari.webViews.buttons["Wpisz kod"].firstMatch.exists && safari.webViews.buttons["Wpisz kod"].firstMatch.isHittable) { drag(from: 0.75, to: 0.4); rest(0.6) }
        press("Wpisz kod"); rest(1.5)
        let code = safari.webViews.textFields["Kod podarunkowy"].firstMatch
        if code.waitForExistence(timeout: 10) {
            focus(code); safari.typeText("JAJKO"); shot("30-kod-a")
            press("Odbierz"); rest(0.5); shot("30-kod-b"); rest(2.5); shot("30-kod-c")
            around("30-kod")
            for (index, name) in ["Postać", "Osada"].enumerated() {
                safari.webViews.links[name].firstMatch.tap(); rest(2)
                shot("3\(index + 1)-po-kodzie-a")
                around("3\(index + 1)-po-kodzie")
            }
        } else { shot("30-brak-pola") }
        // A word written in the chat, and then the character by the bar.
        safari.open(URL(string: "https://127.0.0.1:8788/?n=20#/czat")!)
        rest(7); closeWindow()
        let line = safari.webViews.textFields.firstMatch.exists ? safari.webViews.textFields.firstMatch : safari.webViews.textViews.firstMatch
        if line.waitForExistence(timeout: 20) {
            focus(line); safari.typeText("abc"); shot("20-czat-a")
            press("Postać"); rest(0.3)
            if !safari.webViews.links["Postać"].firstMatch.exists { print("▶︎ brak „Postać”") }
            safari.webViews.links["Postać"].firstMatch.tap()
            rest(2); shot("20-czat-b")
            drag(from: 0.75, to: 0.4); rest(1); shot("20-czat-c")
            drag(from: 0.4, to: 0.7); rest(1); shot("20-czat-d")
        }
    }

    /// Down the page and up it, slowly and by a flick, with a picture of each while it moves and at rest.
    private func around(_ name: String) {
        drag(from: 0.75, to: 0.4); shot("\(name)-dol"); rest(1); shot("\(name)-dol-spokoj")
        drag(from: 0.75, to: 0.3, fast: true); shot("\(name)-dol2"); rest(1.2); shot("\(name)-dol2-spokoj")
        drag(from: 0.4, to: 0.6); shot("\(name)-gora"); rest(1); shot("\(name)-gora-spokoj")
    }

    private func focus(_ field: XCUIElement) {
        for _ in 0..<8 {
            if field.frame.midY > 560, !safari.keyboards.firstMatch.exists { drag(from: 0.6, to: 0.3); rest(1) }
            field.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.5)).tap()
            rest(1.5)
            if safari.keyboards.firstMatch.exists { return }
        }
    }

    /// The windows the game opens by itself at an entry.
    private func closeWindow() {
        for _ in 0..<5 {
            let close = safari.webViews.buttons["Zamknij"].firstMatch
            guard close.waitForExistence(timeout: 4) else { return }
            // (Safari says of a window's cross that it cannot be hit.)
            close.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            rest(1.5)
        }
    }
}
