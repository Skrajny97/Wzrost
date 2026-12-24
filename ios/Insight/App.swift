import UIKit
import UserNotifications

/// What the whole app knows about itself.
enum App {
    /// The page's own address inside the app (ClientSchemeHandler).
    static let scheme = "insight"
    static let page = URL(string: "insight://app/")!

    static let build = Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 1
    static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"

    /// The game's server. A debug build can be pointed at another one, the
    /// simulator's tests at the game running beside them:
    /// `-InsightServer https://127.0.0.1:8788`. It stays with it, also when
    /// opened from its icon.
    static let server: URL = {
        #if DEBUG
        if let address = UserDefaults.standard.string(forKey: "InsightServer"), let url = URL(string: address) {
            UserDefaults.standard.set(address, forKey: "InsightServer")
            return url
        }
        #endif
        return URL(string: "https://insightrpg.com")!
    }()

    /// This build can take the phone's notifications; whether the settings
    /// offer them is the server's word (src/client/push.js).
    static let offersPush = true

    static let background = UIColor(named: "LaunchBackground") ?? .black
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "InsightFresh") { HTTPCookieStorage.shared.removeCookies(since: .distantPast) }
        #endif
        // Set before the launch ends, so a tap on a notification that opens
        // the app reaches it.
        UNUserNotificationCenter.current().delegate = Notifications.shared
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { await Notifications.shared.registered(deviceToken) }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.backgroundColor = App.background
        window.rootViewController = GameViewController()
        window.makeKeyAndVisible()
        self.window = window
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        // The game is in front of the player: what was announced is on it.
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    }
}
