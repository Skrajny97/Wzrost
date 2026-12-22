import UIKit
import UserNotifications

/// The phone's notifications. The server cannot send them through Apple yet
/// (build plan, stage 3), so for now only a debug build offers them.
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
        UIApplication.shared.unregisterForRemoteNotifications()
        return await state()
    }

    /// The addresses the server sends (src/server/push.js), nothing else.
    static func place(in message: [AnyHashable: Any]) -> String? {
        guard let hash = message["url"] as? String, hash.wholeMatch(of: #/\#\/[a-z0-9\/-]{0,80}/#) != nil else { return nil }
        return hash
    }

    /// With the game in front of the player, it shows the same news itself.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        notification.request.content.userInfo["always"] as? Bool == true ? [.banner, .sound] : []
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let hash = Self.place(in: response.notification.request.content.userInfo) else { return }
        if let open { open(hash) } else { waiting = hash }
    }
}
