import AuthenticationServices
import CryptoKit
import UIKit

/// Signing in with Google and with Apple (src/client/native-sign-in.js). The
/// app only asks the player in the phone's own way and hands the page what
/// came back; the server decides whose account it is (src/server/google.js,
/// src/server/apple.js). Each answer is either what the server trades for a
/// session or `result`, a word on why there is nothing.
@MainActor
final class SignIn: NSObject {
    static let shared = SignIn()

    /// The scheme the server sends the browser back with
    /// (src/server/app-sign-in.js). Only this app hears of it: the phone
    /// gives the address to the session that opened the browser.
    nonisolated static let scheme = "insightrpg"

    private var browser: ASWebAuthenticationSession?
    private var asking: CheckedContinuation<[String: String], Never>?
    private var nonce = ""
    private weak var window: UIWindow?

    // MARK: Google

    /// Google in the phone's browser, as Google does not let itself be opened
    /// inside an app's page. `verifier` never leaves the app but to the
    /// game's server, so the code alone is worth nothing to anyone.
    func google(server: URL, ref: String, over window: UIWindow?) async -> [String: String] {
        guard browser == nil else { return ["result": "cancelled"] }
        let verifier = Self.random()
        guard let start = Self.googleStart(server: server, verifier: verifier, ref: ref) else { return ["result": "failed"] }
        self.window = window
        let answer: [String: String] = await withCheckedContinuation { continuation in
            // A browser that does not open may call back too: one answer only.
            var open = true
            func say(_ words: [String: String]) {
                guard open else { return }
                open = false
                continuation.resume(returning: words)
            }
            let session = ASWebAuthenticationSession(url: start, callbackURLScheme: Self.scheme) { back, error in
                if let back { return say(Self.googleAnswer(back, verifier: verifier)) }
                say(["result": (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin ? "cancelled" : "failed"])
            }
            session.presentationContextProvider = self
            browser = session
            if !session.start() { say(["result": "failed"]) }
        }
        browser = nil
        return answer
    }

    nonisolated static func googleStart(server: URL, verifier: String, ref: String) -> URL? {
        guard var address = URLComponents(url: server, resolvingAgainstBaseURL: false) else { return nil }
        address.path = "/api/auth/google/start"
        address.queryItems = [URLQueryItem(name: "mode", value: "app"), URLQueryItem(name: "challenge", value: base64url(Data(SHA256.hash(data: Data(verifier.utf8)))))]
        // The code of a player's link: letters and digits only.
        if ref.wholeMatch(of: #/[A-Za-z0-9]{4,16}/#) != nil { address.queryItems?.append(URLQueryItem(name: "ref", value: ref)) }
        return address.url
    }

    /// What the server's address back says: a code to trade, or how it went.
    nonisolated static func googleAnswer(_ url: URL, verifier: String) -> [String: String] {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let value = { (name: String) in items.first { $0.name == name }?.value ?? "" }
        guard url.scheme == scheme, url.host() == "auth" else { return ["result": "failed"] }
        if value("code").wholeMatch(of: #/[A-Za-z0-9_\-]{43}/#) != nil { return ["code": value("code"), "verifier": verifier] }
        return ["result": value("google").wholeMatch(of: #/[A-Za-z]{1,20}/#) != nil ? value("google") : "failed"]
    }

    // MARK: Apple

    /// Apple's own sheet. The token it gives names the SHA-256 of `nonce`,
    /// and the server gets the number itself, so a token taken from
    /// elsewhere signs nobody in.
    func apple(over window: UIWindow?) async -> [String: String] {
        guard asking == nil else { return ["result": "cancelled"] }
        self.window = window
        nonce = Self.random()
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.email]
        request.nonce = Self.hex(Data(SHA256.hash(data: Data(nonce.utf8))))
        return await withCheckedContinuation { continuation in
            asking = continuation
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    private func answer(_ words: [String: String]) {
        asking?.resume(returning: words)
        asking = nil
        nonce = ""
    }

    // MARK: Numbers

    /// 32 random bytes in 43 letters, digits, "-" and "_".
    nonisolated static func random() -> String {
        var generator = SystemRandomNumberGenerator()
        return base64url(Data((0..<32).map { _ in UInt8.random(in: .min ... .max, using: &generator) }))
    }

    nonisolated static func base64url(_ data: Data) -> String {
        data.base64EncodedString().replacing("+", with: "-").replacing("/", with: "_").replacing("=", with: "")
    }

    nonisolated static func hex(_ data: Data) -> String {
        data.map { String(format: "%02x", $0) }.joined()
    }
}

extension SignIn: ASWebAuthenticationPresentationContextProviding, ASAuthorizationControllerPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window ?? ASPresentationAnchor() }
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window ?? ASPresentationAnchor() }
}

extension SignIn: ASAuthorizationControllerDelegate {
    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential, let token = credential.identityToken else { return answer(["result": "failed"]) }
        answer([
            "token": String(decoding: token, as: UTF8.self),
            "nonce": nonce,
            "code": credential.authorizationCode.map { String(decoding: $0, as: UTF8.self) } ?? "",
        ])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: any Error) {
        answer(["result": (error as? ASAuthorizationError)?.code == .canceled ? "cancelled" : "failed"])
    }
}
