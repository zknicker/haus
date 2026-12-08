#if os(iOS)
import ObjectiveC
import SwiftUI
import UIKit

/// What one row's anchor offers when pressed.
struct RowPeekContent {
    let menu: () -> [[RowMenuItem]]
    let open: () -> Void
    let cornerRadius: CGFloat
    let preview: () -> AnyView
}

/// A zero-touch view behind a row that marks its frame and carries its peek.
/// SwiftUI's context menu cannot open the destination when its preview is
/// tapped, so the press is UIKit's: the anchor registers with a hub on the
/// view that hosts the row (its list cell), which owns the one interaction.
struct RowPeekAnchor: UIViewRepresentable {
    let content: RowPeekContent

    func makeUIView(context: Context) -> RowPeekAnchorView {
        RowPeekAnchorView(content: content)
    }

    func updateUIView(_ view: RowPeekAnchorView, context: Context) {
        view.content = content
    }
}

final class RowPeekAnchorView: UIView {
    var content: RowPeekContent
    private weak var hub: RowPeekHub?

    init(content: RowPeekContent) {
        self.content = content
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        backgroundColor = .clear
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        hub?.remove(self)
        hub = nil
        guard window != nil, let host = Self.host(above: self) else { return }
        hub = RowPeekHub.hub(on: host)
        hub?.add(self)
    }

    /// The list cell the row lives in, or failing that the hosting view
    /// drawing it.
    private static func host(above view: UIView) -> UIView? {
        var hosting: UIView?
        var next = view.superview
        while let candidate = next {
            if candidate is UICollectionViewCell || candidate is UITableViewCell { return candidate }
            if hosting == nil, String(describing: type(of: candidate)).contains("HostingView") { hosting = candidate }
            next = candidate.superview
        }
        return hosting
    }
}

/// One context-menu interaction per host, answering for whichever of its
/// anchors the press landed on: the anchor's frame lifts, the destination's
/// peek grows from it with the anchor's menu below, and a tap on the peek
/// opens the destination.
@MainActor
final class RowPeekHub: NSObject, UIContextMenuInteractionDelegate {
    private weak var host: UIView?
    private let anchors = NSHashTable<RowPeekAnchorView>.weakObjects()
    private weak var pressed: RowPeekAnchorView?
    private var interaction: UIContextMenuInteraction?

    private static var key: UInt8 = 0

    static func hub(on host: UIView) -> RowPeekHub {
        if let hub = objc_getAssociatedObject(host, &key) as? RowPeekHub { return hub }
        let hub = RowPeekHub()
        hub.host = host
        objc_setAssociatedObject(host, &key, hub, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
        return hub
    }

    func add(_ anchor: RowPeekAnchorView) {
        anchors.add(anchor)
        guard interaction == nil, let host else { return }
        let interaction = UIContextMenuInteraction(delegate: self)
        host.addInteraction(interaction)
        self.interaction = interaction
    }

    func remove(_ anchor: RowPeekAnchorView) {
        anchors.remove(anchor)
        guard anchors.allObjects.isEmpty, let interaction else { return }
        host?.removeInteraction(interaction)
        self.interaction = nil
    }

    // MARK: UIContextMenuInteractionDelegate

    func contextMenuInteraction(
        _ interaction: UIContextMenuInteraction,
        configurationForMenuAtLocation location: CGPoint
    ) -> UIContextMenuConfiguration? {
        guard let host,
              let anchor = anchors.allObjects.first(where: { $0.window != nil && frame(of: $0, in: host).contains(location) })
        else { return nil }
        pressed = anchor
        let content = anchor.content
        let size = Self.peekSize(in: host.window?.bounds.size ?? host.bounds.size)
        return UIContextMenuConfiguration(identifier: nil) {
            let controller = UIHostingController(rootView: content.preview())
            controller.preferredContentSize = size
            controller.view.backgroundColor = .clear
            return controller
        } actionProvider: { _ in
            let groups = content.menu()
            return groups.allSatisfy(\.isEmpty) ? nil : RowMenuBuilder.menu(groups)
        }
    }

    func contextMenuInteraction(
        _ interaction: UIContextMenuInteraction,
        configuration: UIContextMenuConfiguration,
        highlightPreviewForItemWithIdentifier identifier: any NSCopying
    ) -> UITargetedPreview? {
        targetedPreview()
    }

    func contextMenuInteraction(
        _ interaction: UIContextMenuInteraction,
        configuration: UIContextMenuConfiguration,
        dismissalPreviewForItemWithIdentifier identifier: any NSCopying
    ) -> UITargetedPreview? {
        targetedPreview()
    }

    func contextMenuInteraction(
        _ interaction: UIContextMenuInteraction,
        willPerformPreviewActionForMenuWith configuration: UIContextMenuConfiguration,
        animator: any UIContextMenuInteractionCommitAnimating
    ) {
        animator.preferredCommitStyle = .dismiss
        let open = pressed?.content.open
        animator.addCompletion { open?() }
    }

    /// The pressed row alone, cut out of its host at its own corner.
    private func targetedPreview() -> UITargetedPreview? {
        guard let host, let anchor = pressed, anchor.window != nil else { return nil }
        let rect = frame(of: anchor, in: host)
        let parameters = UIPreviewParameters()
        parameters.visiblePath = UIBezierPath(roundedRect: rect, cornerRadius: anchor.content.cornerRadius)
        parameters.backgroundColor = .clear
        return UITargetedPreview(
            view: host,
            parameters: parameters,
            target: UIPreviewTarget(container: host, center: CGPoint(x: host.bounds.midX, y: host.bounds.midY))
        )
    }

    private func frame(of anchor: RowPeekAnchorView, in host: UIView) -> CGRect {
        anchor.convert(anchor.bounds, to: host)
    }

    /// ChatGPT's peek: most of the width, about half the height.
    static func peekSize(in window: CGSize) -> CGSize {
        CGSize(width: min(window.width - 32, 440), height: min(window.height * 0.45, 420))
    }
}
#endif
