import SwiftUI

extension View {
    /// A tab root or list screen's centered title at 17pt medium Inter, as Capy
    /// sets it. Under stock bars it leads the toolbar row instead, never
    /// centered: 20 pt semibold in a split tab's list column, and the 17 pt
    /// title on the Duo's outer display. The navigation title stays the same
    /// string for Back and VoiceOver.
    func hausScreenTitle(_ title: String) -> some View {
        modifier(ScreenTitle(title: title))
    }

    @ViewBuilder
    func inlineNavigationTitle(_ title: String, subtitle: String?) -> some View {
        #if os(iOS)
        if let subtitle {
            navigationTitle(title)
                .navigationSubtitle(subtitle)
                .navigationBarTitleDisplayMode(.inline)
        } else {
            navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
        }
        #else
        navigationTitle(title)
        #endif
    }
}

private struct ScreenTitle: ViewModifier {
    let title: String

    @Environment(\.isListColumn) private var isListColumn
    @Environment(\.shellChrome) private var shellChrome

    func body(content: Content) -> some View {
        #if os(iOS)
        if shellChrome == .stock {
            content
                .navigationTitle(title)
                .hausInlineNavigationTitle()
                .toolbar {
                    ToolbarItem(placement: .principal) {
                        Color.clear.frame(width: 1, height: 1).accessibilityHidden(true)
                    }
                    .sharedBackgroundVisibility(.hidden)
                    ToolbarItem(placement: .topBarLeading) {
                        HausScreenTitle(title: title, role: isListColumn ? .densePageTitle : .screenTitle)
                            .fixedSize()
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
        } else {
            content
                .navigationTitle(title)
                .hausInlineNavigationTitle()
                .toolbar {
                    ToolbarItem(placement: .principal) {
                        HausScreenTitle(title: title)
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
        }
        #else
        content.navigationTitle(title)
        #endif
    }
}

private struct HausScreenTitle: View {
    let title: String
    var role = HausTextRole.screenTitle

    var body: some View {
        Text(title)
            .hausFont(role)
            .kerning(role == .densePageTitle ? -0.3 : 0)
            .foregroundStyle(HausPlatformColor.label)
            .lineLimit(1)
            .accessibilityAddTraits(.isHeader)
    }
}
