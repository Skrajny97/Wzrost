import Foundation
import Network

/// A word sent to a local port and the answer to it, both ended by the
/// connection's end or a zero byte (ios/ci/host.mjs, ios/Insight/Probe.swift).
enum Wire {
    static func ask(_ port: UInt16, _ words: String, timeout: TimeInterval) -> String? {
        let connection = NWConnection(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!, using: .tcp)
        let done = DispatchSemaphore(value: 0)
        let queue = DispatchQueue(label: "wire")
        var answer = Data()
        var ended = false
        func finish() {
            guard !ended else { return }
            ended = true
            done.signal()
        }
        func read() {
            connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { data, _, last, error in
                answer.append(data ?? Data())
                if last || error != nil { finish() } else { read() }
            }
        }
        connection.stateUpdateHandler = { state in
            switch state {
            case .failed, .waiting: finish()
            default: break
            }
        }
        connection.start(queue: queue)
        connection.send(content: Data(words.utf8) + [0], completion: .contentProcessed { _ in read() })
        let came = done.wait(timeout: .now() + timeout) == .success
        connection.cancel()
        return came && !answer.isEmpty ? String(decoding: answer, as: UTF8.self) : nil
    }
}

/// The Mac under the simulator (ios/ci/host.mjs).
enum Host {
    @discardableResult
    static func call(_ words: String, timeout: TimeInterval = 90) -> String {
        Wire.ask(8790, words, timeout: timeout) ?? "failed"
    }
}
