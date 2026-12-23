import XCTest

/// Only by hand (ios.yml, the parts "jazda-app" and "jazda-safari"): the
/// mounts filmed on a trip at their own speed, in the app and in Safari, for
/// a comparison of every picture of the film with the sheet it is drawn from.
/// Which scenes: ios/ci/scenes.mjs, those named in RIDES or all of them.
@MainActor
final class RideTests: XCTestCase {
    private struct Account: Decodable { let login: String, password: String }

    override func setUp() async throws { continueAfterFailure = true }

    private func rides() -> [String] {
        Host.call("rides").split(separator: " ").map(String.init)
    }

    private func film(_ name: String, seconds: Double) {
        Host.call("record jazda-\(name)")
        Thread.sleep(forTimeInterval: seconds)
        Host.call("stop")
    }

    func testInTheApp() throws {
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
        for name in rides() {
            let hash = Host.call("scene \(name)")
            _ = game.see("location.hash = '\(hash)'; setTimeout(() => location.reload(), 50); return true")
            game.rest(3)
            try game.wait(for: "#view-game:not([hidden])")
            try game.wait("the scene \(name)") { game.see("return Boolean(document.querySelector('.scene-walk'))") as? Bool == true }
            game.closeWindows(quiet: 1, atMost: 6)
            film("app-\(name)", seconds: 6)
            // Scrolled off the screen and back, then out of the app and back.
            game.app.swipeUp(velocity: .fast)
            game.rest(3)
            game.app.swipeDown(velocity: .fast)
            film("app-\(name)-wraca", seconds: 3)
            XCUIDevice.shared.press(.home)
            game.rest(2)
            game.app.activate()
            film("app-\(name)-z-tla", seconds: 3)
        }
    }

    /// A field with the keyboard on it: Safari's bar at the bottom may lie
    /// over it, and the page moves as the keyboard comes.
    private func focus(_ field: XCUIElement, in safari: XCUIApplication) throws {
        for _ in 0..<8 {
            if field.frame.midY > 560, !safari.keyboards.firstMatch.exists {
                let from = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6))
                from.press(forDuration: 0.05, thenDragTo: safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)))
                Thread.sleep(forTimeInterval: 1)
            }
            field.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.5)).tap()
            Thread.sleep(forTimeInterval: 1.5)
            if field.value(forKey: "hasKeyboardFocus") as? Bool == true { return }
        }
        Host.call("shot jazda-safari-pole")
        throw Game.NotThere(description: "the keyboard on a field in Safari")
    }

    func testInSafari() throws {
        Host.call("network on")
        let account = try JSONDecoder().decode(Account.self, from: Data(Host.call("seed", timeout: 240).utf8))
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        safari.open(URL(string: "https://127.0.0.1:8788/")!)
        let login = safari.webViews.textFields.firstMatch
        XCTAssertTrue(login.waitForExistence(timeout: 180), "the login in Safari")
        Thread.sleep(forTimeInterval: 3)
        try focus(login, in: safari)
        login.typeText(account.login)
        // The keyboard lies over the next field: away with it first.
        let done = safari.toolbars.buttons.element(boundBy: safari.toolbars.buttons.count - 1)
        if done.exists, done.isHittable { done.tap() } else { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.58)).tap() }
        Thread.sleep(forTimeInterval: 2)
        let password = safari.webViews.secureTextFields.firstMatch
        try focus(password, in: safari)
        password.typeText(account.password + "\n")
        Thread.sleep(forTimeInterval: 8)
        for word in ["Nie teraz", "Nigdy na tej stronie", "Not Now"] where safari.buttons[word].firstMatch.exists { safari.buttons[word].firstMatch.tap() }
        Host.call("shot jazda-safari-po-logowaniu")
        for (index, name) in rides().enumerated() {
            Host.call("scene \(name)")
            // Another address each time, so that the page is loaded anew.
            safari.open(URL(string: "https://127.0.0.1:8788/?n=\(index)#/walka")!)
            _ = safari.webViews.staticTexts["Bobrowe Tamy"].firstMatch.waitForExistence(timeout: 90)
            Thread.sleep(forTimeInterval: 1)
            let close = safari.webViews.buttons["Zamknij"].firstMatch
            if close.exists, close.isHittable { close.tap() }
            film("safari-\(name)", seconds: 6)
            safari.swipeUp(velocity: .fast)
            Thread.sleep(forTimeInterval: 3)
            safari.swipeDown(velocity: .fast)
            film("safari-\(name)-wraca", seconds: 3)
            XCUIDevice.shared.press(.home)
            Thread.sleep(forTimeInterval: 2)
            safari.activate()
            film("safari-\(name)-z-tla", seconds: 3)
        }
    }
}
