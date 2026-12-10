import SwiftUI

#if canImport(UIKit)

/// One icon in the tab bar. A missing `image` falls back to the symbol.
/// `badge` is the count the system tab bar's `.badge` would show; zero
/// hides it.
public struct HausTabBarItem<Tab: Hashable>: Identifiable {
    public let tab: Tab
    public let label: String
    public let systemImage: String
    public let image: Image?
    public let badge: Int

    public init(_ tab: Tab, label: String, systemImage: String, image: Image? = nil, badge: Int = 0) {
        self.tab = tab
        self.label = label
        self.systemImage = systemImage
        self.image = image
        self.badge = badge
    }

    public var id: Tab { tab }

    /// The label VoiceOver reads, with the badge's count when it shows.
    public var accessibilityLabel: String {
        badge > 0 ? "\(label), \(badge)" : label
    }
}

/// The bottom chrome measured from Capy: a 49pt glass capsule of icon-only
/// tabs, with the "Ask anything" field 9pt above it when there is one. It
/// stays full size while the content scrolls.
public struct HausBottomChrome<Tab: Hashable>: View {
    @Binding private var selection: Tab
    private let items: [HausTabBarItem<Tab>]
    private let onAsk: (() -> Void)?

    public static var barHeight: CGFloat { 49 }
    public static var accessoryHeight: CGFloat { 47 }
    public static var gap: CGFloat { 9 }

    public init(selection: Binding<Tab>, items: [HausTabBarItem<Tab>], onAsk: (() -> Void)?) {
        _selection = selection
        self.items = items
        self.onAsk = onAsk
    }

    public var body: some View {
        GlassEffectContainer(spacing: Self.gap) {
            VStack(spacing: Self.gap) {
                if let onAsk {
                    AskAnythingAccessory(action: onAsk)
                        .frame(height: Self.accessoryHeight)
                        .glassEffect(.regular.interactive(), in: .capsule)
                }
                HausTabBar(selection: $selection, items: items)
                    .glassEffect(.regular.interactive(), in: .capsule)
            }
            .padding(.horizontal, 21)
        }
    }
}
#endif
