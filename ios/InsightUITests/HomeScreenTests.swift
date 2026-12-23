import XCTest

/// Only by hand (ios.yml, a row with the part "ekran"): the game added to
/// the home screen from Safari, as players without the app have it. Whether
/// its page runs under the clock there too, as it does in the app.
@MainActor
final class HomeScreenTests: XCTestCase {
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() async throws { continueAfterFailure = false }

    /// The first of these names on the screen, tapped.
    private func tap(_ names: [String], in app: XCUIApplication, scroll: Bool = false, turns: Int = 10, before: () -> Void = {}) throws {
        for _ in 0..<turns {
            // A tip of the newer Safari lies over its menu once it is touched.
            let tip = app.otherElements["TipView"].buttons.firstMatch
            if tip.exists { tip.tap() }
            for name in names {
                for kind in [app.buttons, app.cells, app.menuItems, app.staticTexts] {
                    let one = kind[name].firstMatch
                    if one.exists, one.isHittable {
                        print("▶︎ taps \(one.identifier): \(one.label)")
                        before()
                        one.tap()
                        return
                    }
                }
            }
            if scroll { app.swipeUp() }
            Thread.sleep(forTimeInterval: 2)
        }
        let seen = app.debugDescription.split(separator: "\n").filter { $0.contains("label:") || $0.contains("identifier:") }.map { $0.trimmingCharacters(in: .whitespaces).prefix(110) }
        for line in seen.suffix(70) { print("▶︎ sees \(line)") }
        Host.call("shot ekran-\(names[0].lowercased().filter(\.isLetter))-failed")
        throw Game.NotThere(description: names[0])
    }

    /// The game in Safari, and there what „Udostępnij” opens.
    private func openMenu(_ mark: String) throws {
        Host.call("network on")
        safari.launch()
        safari.open(URL(string: "https://127.0.0.1:8788/")!)
        _ = safari.staticTexts["[ SYSTEM ]"].firstMatch.waitForExistence(timeout: 180)
        Thread.sleep(forTimeInterval: 5)
        Host.call("shot ekran-\(mark)1-safari")
        do { try tap(["ShareButton"], in: safari, turns: 3) } catch {
            // A newer Safari keeps it in the menu beside the address.
            try tap(["MoreMenuButton", "PageFormatMenuButton"], in: safari)
            Thread.sleep(forTimeInterval: 3)
            Host.call("shot ekran-\(mark)1-menu")
            try tap(["ShareButton", "Udostępnij", "Share"], in: safari)
        }
    }

    /// The same words in English, up to the item itself: what the game's own
    /// steps have to call it (src/client/install.js).
    func testTheWordsInEnglish() throws {
        safari.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        try openMenu("en-")
        try tap(["Add to Home Screen"], in: safari, scroll: true, before: { Host.call("shot ekran-en-lista") })
        Thread.sleep(forTimeInterval: 3)
        Host.call("shot ekran-en-2-dodaj")
    }

    func testAddedFromSafari() throws {
        try openMenu("")
        Thread.sleep(forTimeInterval: 3)
        try tap(["Do ekranu głównego", "Dodaj do ekranu głównego", "Do ekranu początkowego"], in: safari, scroll: true, before: { Host.call("shot ekran-lista") })
        Thread.sleep(forTimeInterval: 3)
        Host.call("shot ekran-2-dodaj")
        try tap(["Dodaj", "Add"], in: safari)
        Thread.sleep(forTimeInterval: 4)
        XCUIDevice.shared.press(.home)
        let icon = home.icons.matching(NSPredicate(format: "label == %@", "Insight")).firstMatch
        for _ in 0..<5 where !(icon.exists && icon.isHittable) {
            home.swipeLeft()
            Thread.sleep(forTimeInterval: 1)
        }
        print("▶︎ icons: \(home.icons.allElementsBoundByIndex.map(\.label).filter { $0.contains("Insight") })")
        icon.tap()
        let game = XCUIApplication(bundleIdentifier: "com.apple.webapp")
        _ = game.staticTexts["[ SYSTEM ]"].firstMatch.waitForExistence(timeout: 90)
        Thread.sleep(forTimeInterval: 5)
        // Where the page itself begins: 0 under the clock, 59 or so below it.
        print("▶︎ the page: \(game.webViews.firstMatch.exists ? "\(game.webViews.firstMatch.frame)" : "not found"), the screen: \(home.frame), the picture of the game: \(game.images.firstMatch.exists ? "\(game.images.firstMatch.frame)" : "-")")
        Host.call("shot ekran-3-gra")
    }
}
