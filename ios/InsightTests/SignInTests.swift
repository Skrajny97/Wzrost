import CryptoKit
import XCTest

@testable import Insight

/// What the app sends the phone's browser for, and what it takes back.
final class SignInTests: XCTestCase {
    private let server = URL(string: "https://insightrpg.com")!
    private let code = String(repeating: "a", count: 43)

    func testTheBrowserGetsOnlyTheHashOfTheSecret() throws {
        let verifier = SignIn.random()
        XCTAssertNotNil(verifier.wholeMatch(of: #/[A-Za-z0-9_\-]{43}/#))
        XCTAssertNotEqual(verifier, SignIn.random())
        let url = try XCTUnwrap(SignIn.googleStart(server: server, verifier: verifier, ref: "K7M2QX"))
        XCTAssertFalse(url.absoluteString.contains(verifier))
        let items = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        XCTAssertEqual(url.host(), "insightrpg.com")
        XCTAssertEqual(url.path(), "/api/auth/google/start")
        XCTAssertEqual(items.first { $0.name == "mode" }?.value, "app")
        XCTAssertEqual(items.first { $0.name == "ref" }?.value, "K7M2QX")
        XCTAssertEqual(items.first { $0.name == "challenge" }?.value, SignIn.base64url(Data(SHA256.hash(data: Data(verifier.utf8)))))
        let odd = try XCTUnwrap(SignIn.googleStart(server: server, verifier: verifier, ref: "a&mode=link"))
        XCTAssertFalse(odd.absoluteString.contains("link"))
    }

    /// The server counts the same (src/server/app-sign-in.js): the example of
    /// RFC 7636, appendix B.
    func testTheHashIsTheServers() throws {
        let url = try XCTUnwrap(SignIn.googleStart(server: server, verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", ref: ""))
        XCTAssertTrue(url.absoluteString.hasSuffix("challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"))
    }

    func testTheAnswer() throws {
        let answer = { (address: String) in SignIn.googleAnswer(URL(string: address)!, verifier: "secret") }
        XCTAssertEqual(answer("insightrpg://auth?code=\(code)"), ["code": code, "verifier": "secret"])
        XCTAssertEqual(answer("insightrpg://auth?google=cancelled"), ["result": "cancelled"])
        for odd in ["insightrpg://auth", "insightrpg://auth?code=short", "insightrpg://auth?google=%3Cb%3E", "insightrpg://elsewhere?code=\(code)", "https://auth?code=\(code)"] {
            XCTAssertEqual(answer(odd), ["result": "failed"], odd)
        }
    }

    @MainActor
    func testTheAddressOfAPhone() throws {
        XCTAssertEqual(SignIn.hex(Data([0, 10, 255])), "000aff")
        let words = try XCTUnwrap(Notifications.words(on: "000aff"))
        XCTAssertEqual(words, "{\"sandbox\":true,\"token\":\"000aff\"}")
    }
}
