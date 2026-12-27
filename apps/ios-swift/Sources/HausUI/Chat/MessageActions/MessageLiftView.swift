import SwiftUI

#if os(iOS)

/// A lifted message over the dimmed screen (iMessage's long press): the
/// message in its own shape where it was pressed, the reaction bar floating
/// above it, and the menu below. A tap anywhere else puts it back.
struct MessageLiftView: View {
    let target: MessageLiftTarget
    let reactions: MessageLiftReactions?
    let groups: [[MessageAction]]
    let summary: (count: String, names: String)?
    let isShown: Bool
    let onAction: (MessageAction) -> Void
    let onReactors: () -> Void
    let onDismiss: () -> Void

    @State private var barSize = CGSize(width: 300, height: 50)
    @State private var menuSize = CGSize(width: MessageLiftMenu.width, height: 200)

    var body: some View {
        GeometryReader { proxy in
            let bounds = CGRect(origin: .zero, size: proxy.size)
                .inset(by: proxy.safeAreaInsets, margin: 12)
            ZStack(alignment: .topLeading) {
                backdrop
                if let frame = target.frame {
                    placed(MessageLiftLayout.place(
                        shape: MessageLiftShape.outset(frame, layout: target.layout),
                        edge: edge,
                        bar: barSize,
                        menu: menuSize,
                        in: bounds
                    ))
                } else {
                    centred(in: bounds)
                }
            }
        }
        .ignoresSafeArea()
    }

    private var backdrop: some View {
        Rectangle()
            .fill(Color.black.opacity(0.5))
            .opacity(isShown ? 1 : 0)
            .ignoresSafeArea()
            .onTapGesture(perform: onDismiss)
            .accessibilityAddTraits(.isButton)
            .accessibilityLabel("Close")
    }

    private func placed(_ layout: MessageLiftLayout) -> some View {
        ZStack(alignment: .topLeading) {
            MessageLiftShape(target: target, height: layout.shape.height)
                .frame(width: layout.shape.width, height: layout.shape.height, alignment: .top)
                .offset(x: layout.shape.minX, y: layout.shape.minY)
            bar
                .offset(x: layout.bar.minX, y: layout.bar.minY)
            menu
                .offset(x: layout.menu.minX, y: layout.menu.minY)
        }
    }

    private func centred(in bounds: CGRect) -> some View {
        VStack(alignment: edge == .leading ? .leading : .trailing, spacing: MessageLiftLayout.gap) {
            bar
            MessageLiftShape(target: target, height: nil)
                .frame(maxWidth: bounds.width * TranscriptBubbleMetrics.widthFraction, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
            menu
        }
        .frame(width: bounds.width, height: bounds.height, alignment: edge == .leading ? .leading : .trailing)
        .offset(x: bounds.minX, y: bounds.minY)
    }

    @ViewBuilder
    private var bar: some View {
        if let reactions {
            MessageReactionBar(
                emoji: reactions.quick,
                ownEmoji: reactions.own,
                onReact: reactions.onReact,
                onMore: reactions.onMore
            )
            .fixedSize()
            .onGeometryChange(for: CGSize.self) { $0.size } action: { barSize = $0 }
            .scaleEffect(isShown ? 1 : 0.4, anchor: edge == .leading ? .bottomLeading : .bottomTrailing)
            .opacity(isShown ? 1 : 0)
        }
    }

    @ViewBuilder
    private var menu: some View {
        if !groups.isEmpty || summary != nil {
            MessageLiftMenu(groups: groups, summary: summary, onAction: onAction, onReactors: onReactors)
                .fixedSize()
                .onGeometryChange(for: CGSize.self) { $0.size } action: { menuSize = $0 }
                .scaleEffect(isShown ? 1 : 0.4, anchor: edge == .leading ? .topLeading : .topTrailing)
                .opacity(isShown ? 1 : 0)
        }
    }

    /// A person's bubble sits at the end edge; a Captain's and a Task agent's
    /// prose at the start.
    private var edge: HorizontalEdge {
        if case .personBubble = target.layout { .trailing } else { .leading }
    }
}

/// What the reaction bar needs: the quick emoji, the viewer's own, and what a
/// press does.
struct MessageLiftReactions {
    let quick: [String]
    let own: Set<String>
    let onReact: (_ emoji: String, _ remove: Bool) -> Void
    let onMore: () -> Void
}

private extension CGRect {
    func inset(by insets: EdgeInsets, margin: CGFloat) -> CGRect {
        CGRect(
            x: minX + insets.leading + margin,
            y: minY + insets.top + margin,
            width: width - insets.leading - insets.trailing - margin * 2,
            height: height - insets.top - insets.bottom - margin * 2
        )
    }
}
#endif
