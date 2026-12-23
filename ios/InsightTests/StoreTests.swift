import StoreKit
import StoreKitTest
import XCTest

@testable import Insight

/// Buying a pack, against Apple's stand-in of its store that runs in the
/// simulator (Insight.storekit): no account and no money.
@MainActor
final class StoreTests: XCTestCase {
    private var session: SKTestSession!
    private let order = "0f8b1f0e-6f0d-4c57-9d52-3a4f0a1c2b3d"

    override func setUp() async throws {
        session = try SKTestSession(configurationFileNamed: "Insight")
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        // On a busy Mac the stand-in's store wakes up slowly, and whoever asks
        // first finds nothing in it.
        for _ in 0..<40 where (try? await Product.products(for: Store.packs))?.isEmpty ?? true {
            try await Task.sleep(for: .seconds(2))
        }
    }

    func testThePacksWithTheirPrices() async throws {
        // Asked straight first, so that a silent store says why.
        let products = try await Product.products(for: Store.packs)
        if products.isEmpty {
            do { _ = try await session.buyProduct(identifier: "ps_250") } catch { XCTFail("the test store: \(error)") }
        }
        XCTAssertEqual(products.count, 4, "the simulator's store has \(products.map(\.id))")
        let offers = await Store.shared.offers()
        XCTAssertEqual(offers.compactMap { $0["id"] }, ["ps_250", "ps_500", "ps_1000", "ps_2500"])
        XCTAssertTrue(offers.allSatisfy { !($0["price"] ?? "").isEmpty })
    }

    /// Bought for the server's order, and still waiting until the server gave
    /// the points, as after a closed app; then gone.
    func testAPurchaseWaitsForTheServer() async throws {
        let bought = await Store.shared.buy("ps_500", order: order)
        XCTAssertEqual(bought["product"], "ps_500", "the answer: \(bought["result"] ?? "none")")
        XCTAssertEqual(bought["order"], order)
        let number = try XCTUnwrap(bought["transaction"])
        let before = await Store.shared.unfinished()
        XCTAssertEqual(before, [bought])
        await Store.shared.finish(number)
        let after = await Store.shared.unfinished()
        XCTAssertEqual(after, [])
    }

    func testNothingButThePacks() async {
        let offers = await Store.shared.offers()
        XCTAssertFalse(offers.isEmpty, "a store with nothing in it would pass the rest")
        let other = await Store.shared.buy("ps_1", order: order)
        XCTAssertEqual(other, ["result": "unavailable"])
        let noOrder = await Store.shared.buy("ps_250", order: "")
        XCTAssertEqual(noOrder, ["result": "unavailable"])
    }
}
