import SwiftUI

/// A Home section or Captain folder label that folds what it heads
/// (`capy-section.tsx`): the muted name, medium for a section and regular
/// for a folder, a chevron that turns when folded, and the label's `…` menu
/// at its end when it has one. On a phone the `…` glyph's trailing edge meets
/// the rows' unread-dot column, as every Home trailing item does.
struct HomeSectionLabel<MenuItems: View>: View {
    enum Tone {
        case section
        case folder
    }

    let title: String
    let tone: Tone
    @Binding var isCollapsed: Bool
    let menu: MenuItems
    /// A long press on the name offers these, lifting the name alone.
    var titleMenu: AnyView?

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .caption) private var chevron: CGFloat = 10
    @ScaledMetric(relativeTo: .caption) private var ellipsis: CGFloat = 15

    init(_ title: String, tone: Tone = .section, isCollapsed: Binding<Bool>, @ViewBuilder menu: () -> MenuItems) {
        self.title = title
        self.tone = tone
        _isCollapsed = isCollapsed
        self.menu = menu()
    }

    var body: some View {
        HStack(spacing: 8) {
            Button { withAnimation(.snappy) { isCollapsed.toggle() } } label: {
                HStack(spacing: 4) {
                    Text(title)
                        .hausFont(role)
                        .lineLimit(1)
                    Image(systemName: "chevron.down")
                        .font(.system(size: chevron, weight: .semibold))
                        .rotationEffect(.degrees(isCollapsed ? -90 : 0))
                        .foregroundStyle(HausPlatformColor.faintInk)
                }
                .foregroundStyle(HausPlatformColor.mutedInk)
                .frame(minHeight: HausDensity.headerButton)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .modifier(TitleMenu(items: titleMenu))
            .accessibilityLabel(title)
            .accessibilityValue(isCollapsed ? "Collapsed" : "Expanded")
            .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            if MenuItems.self != EmptyView.self {
                Menu { menu } label: {
                    Image(systemName: "ellipsis")
                        .font(.system(size: ellipsis, weight: .medium))
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .frame(
                            width: HausDensity.headerButton,
                            height: HausDensity.headerButton,
                            alignment: isDense ? .center : .trailing
                        )
                        .contentShape(.rect.inset(by: -6))
                }
                .accessibilityLabel("\(title) actions")
            }
        }
    }

    private var role: HausTextRole {
        switch (isDense, tone) {
        case (true, .section): .denseRowLabelEmphasized
        case (true, .folder): .denseRowLabel
        case (false, .section): .sectionLabel
        case (false, .folder): .chrome
        }
    }
}

extension HomeSectionLabel where MenuItems == EmptyView {
    init(_ title: String, tone: Tone = .section, isCollapsed: Binding<Bool>) {
        self.init(title, tone: tone, isCollapsed: isCollapsed) { EmptyView() }
    }
}

/// The name's long-press menu: the lift hugs the name on the canvas, never
/// the whole label row or the system's platter grey.
private struct TitleMenu: ViewModifier {
    let items: AnyView?

    func body(content: Content) -> some View {
        if let items {
            content
                .padding(.horizontal, Self.inset)
                .background(HausPlatformColor.canvas)
                .liftsTitle()
                .contextMenu { items }
                .padding(.horizontal, -Self.inset)
        } else {
            content
        }
    }

    private static let inset: CGFloat = 8
}

extension View {
    fileprivate func liftsTitle() -> some View {
        #if os(iOS)
        contentShape(.contextMenuPreview, .rect(cornerRadius: HausRadius.medium))
        #else
        self
        #endif
    }
}
