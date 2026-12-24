import UIKit

/// The app's own screen over the page, in the game's look: the logo as on
/// the launch screen, and under it, when there is something to say, the
/// System's words with a button.
final class SystemView: UIView {
    var onRetry: (() -> Void)?

    private let logo = UIImageView(image: UIImage(named: "LaunchLogo"))
    private let label = UILabel()
    private let text = UILabel()
    private let button = UIButton(type: .system)
    private let words = UIStackView()

    private static let system = UIColor(red: 0x8F / 255, green: 0xE3 / 255, blue: 0xEF / 255, alpha: 1)
    private static let cream = UIColor(red: 0xE7 / 255, green: 0xDC / 255, blue: 0xC2 / 255, alpha: 1)

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = App.background
        logo.layer.magnificationFilter = .nearest

        label.text = "[ SYSTEM ]"
        label.textColor = Self.system
        label.font = .monospacedSystemFont(ofSize: 13, weight: .semibold)

        text.numberOfLines = 0
        text.textAlignment = .center
        text.textColor = Self.cream
        text.font = Self.serif(18)
        text.adjustsFontForContentSizeCategory = true

        var look = UIButton.Configuration.plain()
        look.baseForegroundColor = Self.system
        look.background.strokeColor = Self.system.withAlphaComponent(0.7)
        look.background.backgroundColor = Self.system.withAlphaComponent(0.08)
        look.background.cornerRadius = 10
        look.contentInsets = NSDirectionalEdgeInsets(top: 14, leading: 28, bottom: 14, trailing: 28)
        button.configuration = look
        button.addAction(UIAction { [weak self] _ in self?.onRetry?() }, for: .touchUpInside)

        words.axis = .vertical
        words.alignment = .center
        words.spacing = 14
        for view in [label, text, button] { words.addArrangedSubview(view) }
        words.setCustomSpacing(24, after: text)
        words.isHidden = true

        // The logo stands where the launch screen has it: in the very middle.
        for view in [logo, words] {
            view.translatesAutoresizingMaskIntoConstraints = false
            addSubview(view)
        }
        NSLayoutConstraint.activate([
            logo.centerXAnchor.constraint(equalTo: centerXAnchor),
            logo.centerYAnchor.constraint(equalTo: centerYAnchor),
            words.topAnchor.constraint(equalTo: logo.bottomAnchor, constant: 32),
            words.leadingAnchor.constraint(equalTo: layoutMarginsGuide.leadingAnchor, constant: 16),
            words.trailingAnchor.constraint(equalTo: layoutMarginsGuide.trailingAnchor, constant: -16),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("not from a storyboard") }

    private static func serif(_ size: CGFloat) -> UIFont {
        let base = UIFont.systemFont(ofSize: size)
        let font = base.fontDescriptor.withDesign(.serif).map { UIFont(descriptor: $0, size: size) } ?? base
        return UIFontMetrics(forTextStyle: .body).scaledFont(for: font)
    }

    /// Only the logo, as at the launch.
    func quiet() { words.isHidden = true }

    func say(_ message: String, button title: String? = nil) {
        text.text = message
        button.configuration?.attributedTitle = title.map { AttributedString($0, attributes: AttributeContainer([.font: UIFont.systemFont(ofSize: 17, weight: .semibold)])) }
        button.isHidden = title == nil
        button.isEnabled = true
        words.isHidden = false
    }

    var isAsking: Bool {
        get { !button.isEnabled }
        set { button.isEnabled = !newValue }
    }
}
