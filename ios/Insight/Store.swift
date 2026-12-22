import StoreKit
import UIKit

/// Buying Punkty Systemu through Apple (src/client/apple-billing.js). The app
/// shows Apple's sheet and tells the page which purchase it was; the server
/// asks Apple about it and gives the points (src/server/payments.js). A
/// purchase is finished only once the server has given them, so one cut
/// short by a closed app or a lost connection comes back at the next start.
@MainActor
final class Store {
    static let shared = Store()

    /// The packs, the same as in data/payments.json.
    static let packs: Set = ["ps_250", "ps_500", "ps_1000", "ps_2500"]

    /// Told when a purchase waits for the page: bought with a parent's
    /// approval, say, or on another of the player's phones.
    var waiting: (() -> Void)?
    private var listening: Task<Void, Never>?

    func listen() {
        guard listening == nil else { return }
        listening = Task { [weak self] in
            for await update in Transaction.updates {
                guard case .verified(let purchase) = update else { continue }
                // Money given back: the server hears of it from Apple itself.
                if purchase.revocationDate == nil { self?.waiting?() } else { await purchase.finish() }
            }
        }
    }

    /// The packs with their prices as Apple shows them to this player.
    func offers() async -> [[String: String]] {
        let products = (try? await Product.products(for: Self.packs)) ?? []
        return products.sorted { $0.price < $1.price }.map { ["id": $0.id, "price": $0.displayPrice] }
    }

    /// Buys a pack for the order `order`, the number the server gave it: Apple
    /// keeps it with the purchase, so the points go to that account's order.
    func buy(_ id: String, order: String) async -> [String: String] {
        guard Self.packs.contains(id), let token = UUID(uuidString: order), AppStore.canMakePayments,
              let product = try? await Product.products(for: [id]).first
        else { return ["result": "unavailable"] }
        do {
            switch try await product.purchase(options: [.appAccountToken(token)]) {
            case .success(.verified(let purchase)):
                return Self.words(on: purchase)
            case .success(.unverified):
                return ["result": "failed"]
            case .pending:
                return ["result": "pending"]
            case .userCancelled:
                return ["result": "cancelled"]
            @unknown default:
                return ["result": "failed"]
            }
        } catch {
            return ["result": "failed"]
        }
    }

    /// The purchases the server has not heard of yet, or has not answered.
    func unfinished() async -> [[String: String]] {
        var list: [[String: String]] = []
        for await one in Transaction.unfinished {
            guard case .verified(let purchase) = one, purchase.revocationDate == nil else { continue }
            list.append(Self.words(on: purchase))
        }
        return list
    }

    /// The server gave the points for it.
    func finish(_ number: String) async {
        for await one in Transaction.unfinished {
            guard case .verified(let purchase) = one, String(purchase.id) == number else { continue }
            await purchase.finish()
        }
    }

    /// Apple's own sheet to ask for the money back: on an iPhone Apple is the
    /// seller, so the answer is Apple's.
    func askForRefund(_ number: String, in scene: UIWindowScene?) async -> String {
        guard let id = UInt64(number), let scene else { return "failed" }
        guard let status = try? await Transaction.beginRefundRequest(for: id, in: scene) else { return "failed" }
        return status == .success ? "asked" : "cancelled"
    }

    private static func words(on purchase: Transaction) -> [String: String] {
        ["transaction": String(purchase.id), "product": purchase.productID, "order": purchase.appAccountToken?.uuidString.lowercased() ?? ""]
    }
}
