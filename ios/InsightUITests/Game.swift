import XCTest

/// The game in the app, as a test plays it: it looks at the page through the
/// debug build's own window on it (Probe.swift) and touches the screen as a
/// player does. Nothing here is printed but the names of the steps: the
/// job's log is public.
@MainActor
struct Game {
    let app: XCUIApplication

    /// `fresh`: signed out, whoever played before.
    static func launch(fresh: Bool = false) -> Game {
        let app = XCUIApplication()
        app.launchArguments = ["-InsightServer", "https://127.0.0.1:8788", "-InsightRemote", "8791", "-AppleLanguages", "(pl)", "-AppleLocale", "pl_PL"]
        if fresh { app.launchArguments += ["-InsightFresh", "YES"] }
        app.launch()
        return Game(app: app)
    }

    struct NotThere: Error, CustomStringConvertible {
        let description: String
    }

    // MARK: Looking

    /// What a function with this body returns on the page.
    func see(_ body: String) -> Any? {
        guard let answer = Wire.ask(8791, body, timeout: 20) else { return nil }
        return try? JSONSerialization.jsonObject(with: Data(answer.utf8), options: .fragmentsAllowed)
    }

    /// The page's layers in the graphics memory (Probe.swift).
    var layers: String { Wire.ask(8791, "layers", timeout: 20) ?? "?" }

    func shows(_ selector: String) -> Bool { see("const e = [...document.querySelectorAll(\(quoted(selector)))].find((e) => e.checkVisibility?.() ?? e.offsetParent); return Boolean(e)") as? Bool == true }

    /// Longer than anything takes: GitHub's machine stands still for a minute
    /// and a half at times, and the game's server on it as well.
    func wait(_ what: String, seconds: Double = 120, until ready: () -> Bool) throws {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if ready() { return }
            Thread.sleep(forTimeInterval: 0.25)
        }
        throw NotThere(description: "nie doczekano się: \(what)")
    }

    func wait(for selector: String, seconds: Double = 120) throws { try wait(selector, seconds: seconds) { shows(selector) } }

    private func quoted(_ text: String) -> String { String(decoding: try! JSONSerialization.data(withJSONObject: text, options: .fragmentsAllowed), as: UTF8.self) }

    // MARK: Touching

    /// A tap in the middle of an element of the page, brought into sight
    /// first; `text`: the one that says so.
    func tap(_ selector: String, text: String? = nil, seconds: Double = 120) throws {
        var place: (Double, Double)?
        try wait("\(selector) \(text ?? "")", seconds: seconds) {
            place = middle(of: selector, text: text)
            return place != nil
        }
        // It may still be sliding into place.
        for _ in 0..<12 {
            Thread.sleep(forTimeInterval: 0.15)
            let now = middle(of: selector, text: text)
            if let now, let place, abs(now.0 - place.0) < 1, abs(now.1 - place.1) < 1 { break }
            place = now ?? place
        }
        tap(place!)
    }

    /// A button and what comes of it. A tap on a busy machine is lost at
    /// times, so without an answer it is given again, as a player would.
    func tap(_ selector: String, toSee shown: String) throws {
        for _ in 0..<5 {
            try tap(selector)
            if (try? wait(for: shown, seconds: 25)) != nil { return }
            guard shows(selector) else { break }
        }
        try wait(for: shown)
    }

    func tap(_ place: (Double, Double)) {
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: place.0, dy: place.1)).tap()
    }

    private func middle(of selector: String, text: String?) -> (Double, Double)? {
        let found = see("""
            const wanted = \(text.map(quoted) ?? "null");
            const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (e.checkVisibility?.() ?? true); };
            const e = [...document.querySelectorAll(\(quoted(selector)))].find((e) => seen(e) && (!wanted || e.textContent.trim().includes(wanted)));
            if (!e) return null;
            let b = e.getBoundingClientRect();
            // The bars at the top and at the bottom are always in sight.
            const top = 60, bottom = innerHeight - 40;
            // What such a bar lies over is not: a tap there would be the bar's.
            const over = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            const covered = Boolean(over) && !e.contains(over) && !over.contains(e) && over.closest('.create-bar, .nav, #topbar') !== null;
            if (covered || b.top + b.height / 2 < top || b.top + b.height / 2 > bottom) {
              if (!window.__sliding || Date.now() - window.__sliding > 1500) { window.__sliding = Date.now(); e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
              if (covered) return null;
              const c = e.getBoundingClientRect();
              if (c.top + c.height / 2 < 0 || c.top + c.height / 2 > innerHeight) return null;
              b = c;
            }
            return [b.left + b.width / 2, b.top + b.height / 2];
            """) as? [Double]
        return found.map { ($0[0], $0[1]) }
    }

    /// Types into a field of the page, with the phone's keyboard.
    func type(_ text: String, into selector: String) throws {
        // The page may move under the finger as the keyboard comes.
        let ready = { app.keyboards.firstMatch.exists && see("return document.activeElement?.matches(\(quoted(selector))) ?? false") as? Bool == true }
        for _ in 0..<4 where !ready() {
            try tap(selector)
            rest(0.8)
        }
        guard ready() else { throw NotThere(description: "pole \(selector) nie przyjmuje pisania") }
        // A busy simulator loses letters: looked at, and typed again if so.
        for _ in 0..<3 {
            app.typeText(text)
            for _ in 0..<12 {
                if see("return document.activeElement.value === \(quoted(text))") as? Bool == true { return }
                rest(0.3)
            }
            _ = see("const field = document.activeElement; field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); return true")
        }
        throw NotThere(description: "pole \(selector) gubi litery")
    }

    func hideKeyboard() {
        let done = app.toolbars.buttons.element(boundBy: app.toolbars.buttons.count - 1)
        if app.keyboards.firstMatch.exists, done.exists { done.tap() }
    }

    func go(_ hash: String) { _ = see("location.hash = \(quoted(hash)); return true") }

    func scroll(_ share: Double = 0.45, slowly: Bool = true) {
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72 - share))
        from.press(forDuration: 0.02, thenDragTo: to, withVelocity: slowly ? .init(500) : .default, thenHoldForDuration: 0)
    }

    /// The fight in the report on the screen, in the middle of it.
    func openFight() throws {
        try wait(for: "[data-guide=report-summary]")
        if !shows(".arena") { try tap("[data-guide=report-fights]") }
        try wait(for: ".arena")
        _ = see("document.querySelector('.arena').scrollIntoView({ block: 'center', behavior: 'smooth' }); return true")
    }

    func rest(_ seconds: Double) { Thread.sleep(forTimeInterval: seconds) }

    /// The windows the game opens by itself at an entry (the week, the days'
    /// reward, the calendar), closed until none comes for some seconds.
    func closeWindows(quiet: Double = 4, atMost: Double = 40) {
        let end = Date().addingTimeInterval(atMost)
        var last = Date()
        while Date() < end, Date().timeIntervalSince(last) < quiet {
            if shows("dialog[open]") {
                _ = see("const d = [...document.querySelectorAll('dialog[open]')].at(-1); (d.querySelector('.sheet-close') ?? d).click(); if (d.open) d.close(); return true")
                last = Date()
            }
            rest(0.5)
        }
    }
}
