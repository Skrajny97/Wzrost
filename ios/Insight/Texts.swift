import Foundation

/// The app's own few words, in the language the game shows (the page says
/// which), before that in the phone's: Polish on a Polish phone, English on
/// any other, as the page chooses too (src/client/i18n.js).
@MainActor
enum Texts {
    private static let key = "language"

    static var language: String {
        get {
            if let chosen = UserDefaults.standard.string(forKey: key) { return chosen }
            return Locale.preferredLanguages.first?.hasPrefix("pl") == false ? "en" : "pl"
        }
        set {
            if ["pl", "en"].contains(newValue) { UserDefaults.standard.set(newValue, forKey: key) }
        }
    }

    private static func say(_ polish: String, _ english: String) -> String { language == "en" ? english : polish }

    // The words of the offline page (src/client/offline.html).
    static var offline: String {
        say(
            "Brak połączenia z siecią. Czas wypraw i ich wyniki liczy serwer, więc gra potrzebuje internetu.",
            "No network connection. The server keeps the time and results of explorations, so the game needs the internet."
        )
    }

    static var offlineMore: String { say("Wyprawy trwają dalej. Wróć, gdy połączenie wróci.", "Your explorations go on. Come back when the connection returns.") }
    static var retry: String { say("Spróbuj ponownie", "Try again") }
    static var updating: String { say("Pobieranie nowej wersji gry…", "Downloading the new version of the game…") }
    static var tooOld: String { say("Ta wersja aplikacji jest już za stara. Zaktualizuj Insight RPG w App Store.", "This version of the app is too old. Update Insight RPG in the App Store.") }
}
