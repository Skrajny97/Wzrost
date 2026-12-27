import UIKit
import UserNotifications

/// The phone's notifications. Apple gives the app an address for this phone,
/// and the server sends the player's news there (src/server/apns.js). The
/// page offers them only where the server can send them.
@MainActor
final class Notifications: NSObject, @preconcurrency UNUserNotificationCenterDelegate {
    enum State: String { case on, off, denied }

    static let shared = Notifications()

    /// Shows a place of the game, by its address after "#".
    var open: ((String) -> Void)? {
        didSet {
            guard let open, let waiting else { return }
            self.waiting = nil
            open(waiting)
        }
    }

    /// Where the phone's address goes (GameViewController).
    var server: GameServer?

    /// The game's server the page plays on, as it says once the game is open
    /// (src/client/server.js): "0" is the game's own.
    var played = "0"

    /// The place of a notification that opened the app, before the page is there.
    private var waiting: String?
    private static let wanted = "notifications"

    func state() async -> State {
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .denied: return .denied
        case .notDetermined: return .off
        default: return UserDefaults.standard.bool(forKey: Self.wanted) ? .on : .off
        }
    }

    /// Asks the player, only ever after a tap on the switch in the settings.
    func ask() async -> State {
        let allowed = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        UserDefaults.standard.set(allowed, forKey: Self.wanted)
        if allowed { UIApplication.shared.registerForRemoteNotifications() }
        return await state()
    }

    func stop() async -> State {
        UserDefaults.standard.set(false, forKey: Self.wanted)
        await tell("/api/push/apns/remove")
        UIApplication.shared.unregisterForRemoteNotifications()
        return await state()
    }

    // MARK: The phone's address

    private var address: String?

    /// At every start: Apple may have changed the address, and the server
    /// forgets one that no longer works.
    func signUpAgain() async {
        if await state() == .on { UIApplication.shared.registerForRemoteNotifications() }
    }

    func registered(_ token: Data) async {
        address = SignIn.hex(token)
        await tell("/api/push/apns")
    }

    /// Tells the server this phone's address, with the player's session.
    private func tell(_ path: String) async {
        guard let server, let address, let body = Self.words(on: address),
              let request = try? server.request(method: "POST", path: path, headers: ["Content-Type": "application/json"], body: body, form: nil)
        else { return }
        _ = try? await server.send(request)
    }

    /// `sandbox`: Apple sends to a build from Xcode through another server
    /// than to one from the store or from TestFlight.
    static func words(on address: String) -> String? {
        #if DEBUG
        let sandbox = true
        #else
        let sandbox = false
        #endif
        guard let data = try? JSONSerialization.data(withJSONObject: ["token": address, "sandbox": sandbox] as [String: Any], options: .sortedKeys) else { return nil }
        return String(decoding: data, as: UTF8.self)
    }

    /// The addresses the server sends (src/server/push.js), nothing else.
    static func place(in message: [AnyHashable: Any]) -> String? {
        guard let hash = message["url"] as? String, hash.wholeMatch(of: #/\#\/[a-z0-9\/-]{0,80}/#) != nil else { return nil }
        return hash
    }

    /// The game's server a place is on: "#/s1/walka" names it. Without a number,
    /// as while the game has one server, none.
    static func server(of place: String) -> String? {
        place.firstMatch(of: #/^\#\/s([0-9])\//#).map { String($0.output.1) }
    }

    /// With the game in front of the player, it shows the same news itself; but
    /// of the server it is on alone, so the news of another come over it.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        let message = notification.request.content.userInfo
        if message["always"] as? Bool == true { return [.banner, .sound] }
        guard let place = Self.place(in: message), let from = Self.server(of: place), from != played else { return [] }
        return [.banner, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let hash = Self.place(in: response.notification.request.content.userInfo) else { return }
        if let open { open(hash) } else { waiting = hash }
    }
}
