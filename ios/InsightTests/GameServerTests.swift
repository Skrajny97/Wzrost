import XCTest

@testable import Insight

/// What the page may ask the app to send, and how it goes out.
final class GameServerTests: XCTestCase {
    private let server = GameServer(base: URL(string: "https://insightrpg.com")!)

    func testOnlyTheApiOfTheGame() throws {
        XCTAssertEqual(try server.address(of: "/api/characters?with=classes").absoluteString, "https://insightrpg.com/api/characters?with=classes")
        for path in ["/", "/client-manifest.json", "api/me", "//evil.example/api/me", "https://evil.example/api/me", "/api/../client-manifest.json", "/api/%2e%2e/index.html", "/apix"] {
            XCTAssertThrowsError(try server.address(of: path), path)
        }
    }

    func testRequest() throws {
        let request = try server.request(method: "POST", path: "/api/me/language", headers: ["Content-Type": "application/json", "X-Lang": "en", "Cookie": "a=b", "Origin": "https://evil.example"], body: "{}", form: nil)
        XCTAssertEqual(request.value(forHTTPHeaderField: "X-Lang"), "en")
        XCTAssertNil(request.value(forHTTPHeaderField: "Cookie"))
        XCTAssertNil(request.value(forHTTPHeaderField: "Origin"))
        XCTAssertEqual(request.httpBody, Data("{}".utf8))
        XCTAssertThrowsError(try server.request(method: "CONNECT", path: "/api/me", headers: [:], body: nil, form: nil))
    }

    func testForm() {
        let body = GameServer.multipart([.init(name: "text", value: "Coś"), .init(name: "image", value: "", filename: "a\"b.jpg", type: "image/jpeg", data: Data([1, 2]))], boundary: "X")
        let start = "--X\r\nContent-Disposition: form-data; name=\"text\"\r\n\r\nCoś\r\n--X\r\nContent-Disposition: form-data; name=\"image\"; filename=\"a%22b.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n"
        XCTAssertEqual(body, Data(start.utf8) + Data([1, 2]) + Data("\r\n--X--\r\n".utf8))
    }

    @MainActor
    func testParts() {
        XCTAssertEqual(ClientSchemeHandler.part("bytes=0-1", of: 10), 0..<2)
        XCTAssertEqual(ClientSchemeHandler.part("bytes=4-", of: 10), 4..<10)
        XCTAssertEqual(ClientSchemeHandler.part("bytes=-3", of: 10), 7..<10)
        XCTAssertEqual(ClientSchemeHandler.part("bytes=5-99", of: 10), 5..<10)
        XCTAssertNil(ClientSchemeHandler.part("bytes=10-", of: 10))
        XCTAssertNil(ClientSchemeHandler.part("lines=1-2", of: 10))
    }

    @MainActor
    func testNotificationPlaces() {
        XCTAssertEqual(Notifications.place(in: ["url": "#/raport/12"]), "#/raport/12")
        XCTAssertNil(Notifications.place(in: ["url": "https://evil.example"]))
        XCTAssertNil(Notifications.place(in: ["url": "#/a'; alert(1)//"]))
        XCTAssertEqual(Notifications.place(in: ["url": "#/s1/walka"]), "#/s1/walka")
        XCTAssertEqual(Notifications.server(of: "#/s1/walka"), "1")
        XCTAssertNil(Notifications.server(of: "#/walka"))
        XCTAssertNil(Notifications.server(of: "#/sklep/s1/punkty"))
    }
}
