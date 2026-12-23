import XCTest

/// Only by hand (ios.yml, a row with the part "paski"): whether WebKit shows
/// all of a mount's strip (src/client/strip.js). It cuts a long layer into
/// tiles and leaves out those an animation brings into the window later
/// (0.8.65: the stag without its front half at the end of each stride). Each
/// picture's place on the strip gets a colour of its own, and the screen is
/// looked at while the animation runs: a paused one is painted anew, whole.
@MainActor
final class StripTests: XCTestCase {
    private struct Account: Decodable { let login: String, password: String }

    override func setUp() async throws { continueAfterFailure = true }

    // MARK: The screen

    /// Of a square of the screen in points: how much is of the places' colours
    /// (green, with the place in blue), and which place.
    private func look(_ box: CGRect) -> (place: Int, shown: Double) {
        let picture = XCUIScreen.main.screenshot().image
        guard let image = picture.cgImage else { return (-1, 0) }
        let scale = Double(image.width) / Double(XCUIApplication(bundleIdentifier: "com.apple.springboard").frame.width)
        let cut = CGRect(x: box.minX * scale, y: box.minY * scale, width: box.width * scale, height: box.height * scale).integral
        guard let part = image.cropping(to: cut) else { return (-1, 0) }
        let (width, height) = (part.width, part.height)
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        guard let context = CGContext(data: &bytes, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return (-1, 0) }
        context.draw(part, in: CGRect(x: 0, y: 0, width: width, height: height))
        var shown = 0
        var places: [Int: Int] = [:]
        for y in stride(from: 3, to: height - 3, by: 3) {
            for x in stride(from: 3, to: width - 3, by: 3) {
                let at = (y * width + x) * 4
                guard bytes[at + 1] > 150, bytes[at] < 100 else { continue }
                shown += 1
                places[(Int(bytes[at + 2]) + 2) / 5, default: 0] += 1
            }
        }
        let all = ((height - 6 + 2) / 3) * ((width - 6 + 2) / 3)
        return (places.max { $0.value < $1.value }?.key ?? -1, Double(shown) / Double(max(1, all)))
    }

    /// Looks until each of `count` places was seen, or for so long; what was
    /// not whole.
    private func watch(_ box: CGRect, count: Int, seconds: Double) -> String {
        var worst: [Int: Double] = [:]
        var empty = 0
        let end = Date().addingTimeInterval(seconds)
        while Date() < end, worst.count < count {
            let (place, shown) = look(box)
            if place < 0 { empty += 1 } else { worst[place] = min(worst[place] ?? 1, shown) }
        }
        let lost = worst.filter { $0.value < 0.93 }.sorted { $0.key < $1.key }.map { "\($0.key): \(Int($0.value * 100))%" }
        return "seen \(worst.count) of \(count), wholly missing \(empty) times, in part \(lost.isEmpty ? "none" : lost.joined(separator: " "))"
    }

    // MARK: The tests

    private func start() throws -> Game {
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
        game.closeWindows(quiet: 2, atMost: 15)
        return game
    }

    /// Bare strips of many sizes, places of 100 × 100: from which length on
    /// something is lost.
    func testHowLong() throws {
        let game = try start()
        for (wide, tall) in [(1000, 100), (1200, 100), (1300, 100), (1500, 100), (2000, 100), (2100, 100), (3000, 100), (4000, 100), (100, 1000), (100, 1200), (100, 1300), (100, 2100), (1000, 1000), (1200, 1200), (1300, 1300)] {
            let count = wide * tall / 10000
            _ = game.see("""
                document.querySelector('#bed')?.remove();
                const canvas = document.createElement('canvas'), across = \(wide / 100), count = \(count);
                canvas.width = \(wide); canvas.height = \(tall);
                Object.assign(canvas.style, { position: 'absolute', top: 0, left: 0, maxWidth: 'none', width: '\(wide)px', height: '\(tall)px', imageRendering: 'pixelated' });
                const draw = canvas.getContext('2d');
                for (let n = 0; n < count; n += 1) { draw.fillStyle = `rgb(0, 220, ${(n % 48) * 5})`; draw.fillRect((n % across) * 100, Math.floor(n / across) * 100, 100, 100); }
                const bed = document.createElement('div'); bed.id = 'bed';
                Object.assign(bed.style, { position: 'fixed', left: '140px', top: '300px', width: '100px', height: '100px', overflow: 'hidden', background: '#f00', zIndex: 2147483647 });
                bed.append(canvas); document.body.append(bed);
                // As the game's own (stepsOf in scene-clock.js).
                const places = Array.from({ length: count }, (_, n) => `translate(${-(n % across) * 100}px, ${-Math.floor(n / across) * 100}px)`);
                const steps = [{ transform: places[0], offset: 0 }];
                for (let n = 1; n < count; n += 1) steps.push({ transform: places[n - 1], offset: n / count }, { transform: places[n], offset: n / count });
                steps.push({ transform: places[count - 1], offset: 1 });
                canvas.animate(steps, { duration: count * 450, iterations: Infinity });
                return true;
                """)
            game.rest(1.5)
            print("▶︎ bed \(wide) × \(tall): \(watch(CGRect(x: 140, y: 300, width: 100, height: 100), count: min(count, 48), seconds: Double(count) * 1.1 + 6))")
        }
        _ = game.see("document.querySelector('#bed')?.remove(); return true")
    }

    /// Every picture of every strip in the game's own scenes.
    func testEveryPicture() throws {
        let game = try start()
        for name in Host.call("scene").split(separator: " ") {
            let hash = Host.call("scene \(name)")
            guard hash == "#/walka" else { continue }
            _ = game.see("location.hash = '\(hash)'; setTimeout(() => location.reload(), 50); return true")
            game.rest(4)
            try game.wait(for: "#view-game:not([hidden])")
            try game.wait("the scene \(name)") { game.see("return Boolean(document.querySelector('.scene-walk'))") as? Bool == true }
            game.closeWindows(quiet: 1.5, atMost: 12)
            _ = game.see("document.querySelector('.scene-walk').scrollIntoView({ block: 'center' }); return true")
            game.rest(3)
            let strips = game.see("return document.querySelectorAll('.scene-strip').length") as? Int ?? 0
            if strips == 0 { print("▶︎ \(name): no strip") }
            for index in 0..<strips {
                // Alone on the scene, each place in its colour, at a pace the
                // screen can be read at; the strip's animation goes on.
                let seen = game.see("""
                    const scene = document.querySelector('.scene-walk'), strip = document.querySelectorAll('.scene-strip')[\(index)], window = strip.parentElement;
                    for (const one of document.querySelectorAll('canvas:not(.scene-strip)')) one.style.visibility = 'hidden';
                    for (const one of scene.querySelectorAll('*')) one.style.visibility = window.contains(one) || one.contains(window) ? 'visible' : 'hidden';
                    const box = window.getBoundingClientRect(), wide = parseFloat(strip.style.width), tall = parseFloat(strip.style.height);
                    const across = Math.round(wide / box.width), down = Math.round(tall / box.height), animation = strip.getAnimations()[0];
                    const count = (animation?.effect.getKeyframes().length ?? 0) / 2, draw = strip.getContext('2d'), w = strip.width / across, h = strip.height / down;
                    window.style.filter = 'none'; window.style.opacity = 1;
                    for (let n = 0; n < across * down; n += 1) { draw.fillStyle = `rgb(0, 220, ${(n % 48) * 5})`; draw.fillRect((n % across) * w, Math.floor(n / across) * h, w, h); }
                    animation?.updatePlaybackRate(animation.effect.getTiming().duration / (count * 450));
                    return { box: [box.x, box.y, box.width, box.height], wide, tall, count, light: window.classList.contains('scene-light'), state: animation?.playState ?? 'none' };
                    """) as? [String: Any]
                guard let seen, let box = seen["box"] as? [Double], let count = seen["count"] as? Int, count > 0 else {
                    print("▶︎ \(name) \(index): \(String(describing: seen))")
                    continue
                }
                game.rest(1)
                // The window may reach over the edge of the scene; what lies inside.
                let whole = CGRect(x: box[0], y: box[1], width: box[2], height: box[3])
                let inside = whole.intersection(CGRect(x: 8, y: 0, width: 377, height: 852))
                print("▶︎ \(name) \(index)\(seen["light"] as? Bool == true ? " light" : ""), \(seen["wide"] ?? "?") × \(seen["tall"] ?? "?"), \(seen["state"] ?? "?"): \(watch(inside, count: count, seconds: Double(count) * 1.1 + 6))")
            }
        }
    }
}
