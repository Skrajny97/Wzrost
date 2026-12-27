import UIKit
import WebKit

/// The page's messages to the app (src/client/native-app.js), each with its
/// answer. Only from the game's own page: the web view shows no other.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "insight"

    private let server: GameServer
    private let updater: ClientUpdater
    private weak var game: GameViewController?

    init(server: GameServer, updater: ClientUpdater, game: GameViewController) {
        self.server = server
        self.updater = updater
        self.game = game
    }

    /// What the page knows of the app, put on it before its first script.
    static func introduction() -> WKUserScript {
        let facts: [String: Any] = ["platform": "ios", "build": App.build, "version": App.version, "site": site, "push": App.offersPush, "signIn": true, "store": true]
        let json = (try? JSONSerialization.data(withJSONObject: facts, options: .withoutEscapingSlashes)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
        return WKUserScript(source: "Object.defineProperty(window, 'insightNative', { value: Object.freeze(\(json)) });", injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    /// The site's address without the slash at its end, for links given to people.
    private static var site: String { App.server.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/")) }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == App.scheme, origin.host == App.page.host(),
              let body = message.body as? [String: Any], let type = body["type"] as? String
        else { return (nil, "refused") }
        let text = { (key: String) in body[key] as? String ?? "" }

        switch type {
        case "api":
            return await api(body)
        case "update":
            let outcome = await updater.check()
            if outcome == .appTooOld { game?.showTooOld() }
            return (outcome == .ready, nil)
        case "shown":
            game?.pageShown()
        case "language":
            Texts.language = text("language")
        case "server":
            Notifications.shared.played = text("server")
        case "copy":
            UIPasteboard.general.string = text("text")
        case "share":
            game?.share(text: text("text"), link: text("url"))
        case "haptic":
            Haptics.play(text("kind"))
        case "phone-settings":
            if let settings = URL(string: UIApplication.openNotificationSettingsURLString) { await UIApplication.shared.open(settings) }
        case "push-state" where App.offersPush:
            return (await Notifications.shared.state().rawValue, nil)
        case "push-ask" where App.offersPush:
            return (await Notifications.shared.ask().rawValue, nil)
        case "push-stop" where App.offersPush:
            return (await Notifications.shared.stop().rawValue, nil)
        case "sign-in-google":
            return (await SignIn.shared.google(server: App.server, ref: text("ref"), over: game?.view.window), nil)
        case "sign-in-apple":
            return (await SignIn.shared.apple(over: game?.view.window), nil)
        case "store-offers":
            return (await Store.shared.offers(), nil)
        case "store-buy":
            return (await Store.shared.buy(text("product"), order: text("order")), nil)
        case "store-unfinished":
            return (await Store.shared.unfinished(), nil)
        case "store-finish":
            await Store.shared.finish(text("transaction"))
        case "store-refund":
            return (await Store.shared.askForRefund(text("transaction"), in: game?.view.window?.windowScene), nil)
        default:
            #if DEBUG
            if type == "probe" {
                Probe.shared.page(body)
                return (true, nil)
            }
            #endif
            return (nil, "unknown message")
        }
        return (true, nil)
    }

    /// A request of the page's to the server's API. Refused like a fetch()
    /// without a connection when the server cannot be reached.
    private func api(_ body: [String: Any]) async -> (Any?, String?) {
        let form = (body["form"] as? [[String: Any]])?.compactMap { part -> GameServer.Part? in
            guard let name = part["name"] as? String else { return nil }
            let data = (part["base64"] as? String).flatMap { Data(base64Encoded: $0) }
            return GameServer.Part(name: name, value: part["value"] as? String ?? "", filename: part["filename"] as? String, type: part["type"] as? String, data: data)
        }
        do {
            let request = try server.request(
                method: body["method"] as? String ?? "GET",
                path: body["path"] as? String ?? "",
                headers: body["headers"] as? [String: String] ?? [:],
                body: body["body"] as? String,
                form: form
            )
            let answer = try await server.send(request)
            return (["status": answer.status, "contentType": answer.contentType, "body": answer.body] as [String: Any], nil)
        } catch {
            #if DEBUG
            Probe.shared.failed(body["path"] as? String ?? "", error)
            #endif
            if error.isNoConnection { game?.requestFailed() }
            return (nil, "network")
        }
    }
}

/// The phone's short taps.
@MainActor
enum Haptics {
    static func play(_ kind: String) {
        switch kind {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "failure": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}
