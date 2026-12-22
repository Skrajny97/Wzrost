import Foundation

/// The game's server, as the app talks to it: the API for the page, with the
/// session's cookie kept here where the page never sees it, and the page's
/// files the app does not have yet.
final class GameServer: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    struct Answer {
        let status: Int
        let contentType: String
        let body: String
    }

    /// One field of a form, or a file in it (base64 from the page).
    struct Part {
        let name: String
        let value: String
        var filename: String?
        var type: String?
        var data: Data?
    }

    enum Refusal: Error { case address, method, answer(Int) }

    let base: URL
    private lazy var api = URLSession(configuration: Self.configuration(cookies: true), delegate: self, delegateQueue: nil)
    private lazy var plain = URLSession(configuration: Self.configuration(cookies: false))

    init(base: URL) {
        self.base = base
    }

    private static func configuration(cookies: Bool) -> URLSessionConfiguration {
        let configuration = cookies ? URLSessionConfiguration.default : .ephemeral
        // The game's answers are of the moment, and its files are kept by
        // ClientFiles.
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.timeoutIntervalForRequest = 30
        configuration.httpAdditionalHeaders = ["X-Insight-App": "ios/\(App.build)"]
        return configuration
    }

    // MARK: The API

    /// The address of a request of the page's: only the API of this server.
    func address(of path: String) throws -> URL {
        guard path.hasPrefix("/api/"), let url = URL(string: path, relativeTo: base)?.absoluteURL,
              url.scheme == base.scheme, url.host() == base.host(), url.port == base.port, url.user() == nil,
              url.standardized.path.hasPrefix("/api/"), !url.path.split(separator: "/").contains("..")
        else { throw Refusal.address }
        return url
    }

    private static let methods: Set = ["GET", "POST", "PUT", "PATCH", "DELETE"]
    private static let headers: Set = ["accept", "content-type", "x-lang"]

    func request(method: String, path: String, headers: [String: String], body: String?, form: [Part]?) throws -> URLRequest {
        guard Self.methods.contains(method) else { throw Refusal.method }
        var request = URLRequest(url: try address(of: path))
        request.httpMethod = method
        for (name, value) in headers where Self.headers.contains(name.lowercased()) { request.setValue(value, forHTTPHeaderField: name) }
        if let form {
            let boundary = "insight-\(UUID().uuidString)"
            request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
            request.httpBody = Self.multipart(form, boundary: boundary)
        } else {
            request.httpBody = body.map { Data($0.utf8) }
        }
        return request
    }

    func send(_ request: URLRequest) async throws -> Answer {
        let (data, response) = try await api.data(for: request)
        let http = response as? HTTPURLResponse
        return Answer(status: http?.statusCode ?? 502, contentType: http?.value(forHTTPHeaderField: "Content-Type") ?? "", body: String(decoding: data, as: UTF8.self))
    }

    /// The server's version (/api/health); nil when it answers with
    /// something else. Throws without a connection.
    func version() async throws -> String? {
        var request = URLRequest(url: base.appending(path: "api/health"))
        request.timeoutInterval = 5
        let (data, _) = try await plain.data(for: request)
        struct Health: Decodable { let version: String }
        return try? JSONDecoder().decode(Health.self, from: data).version
    }

    // MARK: Files

    func file(_ path: String) async throws -> Data {
        guard let url = URL(string: path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? path, relativeTo: base) else { throw Refusal.address }
        var request = URLRequest(url: url)
        request.timeoutInterval = 20
        let (data, response) = try await plain.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 502
        guard status == 200 else { throw Refusal.answer(status) }
        return data
    }

    // MARK: Form

    static func multipart(_ parts: [Part], boundary: String) -> Data {
        // A quote or a line's end in a name would break the part's header.
        func safe(_ text: String) -> String { text.replacing("\"", with: "%22").replacing("\r", with: "%0D").replacing("\n", with: "%0A") }
        var body = Data()
        for part in parts {
            body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(safe(part.name))\"".utf8))
            if let data = part.data {
                body.append(Data("; filename=\"\(safe(part.filename ?? "file"))\"\r\nContent-Type: \(safe(part.type ?? "application/octet-stream"))\r\n\r\n".utf8))
                body.append(data)
            } else {
                body.append(Data("\r\n\r\n\(part.value)".utf8))
            }
            body.append(Data("\r\n".utf8))
        }
        body.append(Data("--\(boundary)--\r\n".utf8))
        return body
    }

    // MARK: URLSessionTaskDelegate

    /// The API answers itself; a redirect (to a sign-in at Google, say) is
    /// not followed with the player's cookie.
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async -> URLRequest? {
        nil
    }
}

extension Error {
    /// The phone has no way to the server, rather than the server saying no
    /// or a slow network keeping the answer.
    var isNoConnection: Bool {
        guard let error = self as? URLError else { return false }
        return [.notConnectedToInternet, .networkConnectionLost, .cannotConnectToHost, .cannotFindHost, .dnsLookupFailed, .dataNotAllowed, .internationalRoamingOff].contains(error.code)
    }
}
