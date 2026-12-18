import AppKit
import NovaClient

/// Live turn details for an Agent engaged in the chat. Journal updates land in place:
/// the row the reader is on stays where it was, and expanded evidence stays open.
@MainActor final class TurnDialog: SurfaceDialog {
    let follow: TurnFollow
    let scroll = NSScrollView()
    let trace = TurnTraceView(frame: .zero)
    let subtitle = NSTextField(labelWithString: "")
    private let agentName: String
    private(set) var done: NSButton!
    private(set) var applied = 0

    init(_ follow: TurnFollow, agentName: String) {
        self.follow = follow
        self.agentName = agentName
        super.init(title: "Turn details")
        subtitle.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        subtitle.textColor = .secondaryLabelColor
        card.addSubview(subtitle)
        scroll.drawsBackground = false
        scroll.borderType = .noBorder
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.documentView = trace
        scroll.setAccessibilityLabel("Turn activity")
        card.addSubview(scroll)
        done = FocusableButton(title: "Done", target: self, action: #selector(close))
        done.bezelStyle = .push
        done.keyEquivalent = "\r"
        done.identifier = .init("dialog.done")
        done.setAccessibilityIdentifier("dialog.done")
        card.addSubview(done)
        trace.toggled = { [weak self] row in self?.relayout(keeping: row) }
        follow.changed = { [weak self] in self?.update() }
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(appHidden), name: NSApplication.didHideNotification, object: nil)
        center.addObserver(self, selector: #selector(appShown), name: NSApplication.didUnhideNotification, object: nil)
    }

    required init?(coder: NSCoder) { nil }

    override var keyLoop: [NSView] { trace.toolButtons + [done] }

    func present(in surface: Surface) {
        sizeCard(to: surface.bounds.size)
        present(in: surface, focus: done)
        update()
    }

    override func dismiss() {
        NotificationCenter.default.removeObserver(self)
        follow.changed = {}
        host?.client.stopFollowingTurn(follow)
        super.dismiss()
    }

    /// Hidden windows let go of the live stream; coming back reconnects and recovers.
    @objc func appHidden() { follow.pause() }
    @objc func appShown() { follow.resume() }

    @objc private func close() { dismiss() }

    override func layout() {
        sizeCard(to: bounds.size)
        super.layout()
        let size = cardSize
        subtitle.frame = CGRect(x: 20, y: size.height - 62, width: size.width - 40, height: 16)
        done.sizeToFit()
        done.frame = CGRect(x: size.width - 20 - max(80, done.frame.width), y: 14,
                            width: max(80, done.frame.width), height: done.frame.height)
        status.frame = CGRect(x: 20, y: done.frame.midY - 8, width: max(0, done.frame.minX - 32), height: 16)
        let frame = CGRect(x: 8, y: done.frame.maxY + 10, width: size.width - 16,
                           height: max(40, size.height - 72 - done.frame.maxY - 10))
        if scroll.frame != frame {
            scroll.frame = frame
            relayout(keeping: nil)
        }
    }

    func update() {
        subtitle.stringValue = agentName + " · " + linkLabel
        subtitle.setAccessibilityLabel(subtitle.stringValue)
        if follow.missing {
            show("This turn has no recorded activity yet.")
        } else if follow.readFailed {
            show("Turn activity is unavailable right now.")
        } else {
            show(nil)
        }
        let anchor = Anchor(trace, clip: scroll.contentView, focus: window?.firstResponder)
        let before = trace.order.map { $0.step?.key }
        trace.apply(follow.steps, width: scroll.contentSize.width)
        if before != trace.order.map({ $0.step?.key }) { relinkKeys() }
        restore(anchor)
        applied += 1
    }

    private var linkLabel: String {
        switch follow.link {
        case .connecting: "Connecting…"
        case .live: "Live"
        case .reconnecting: "Reconnecting…"
        case .paused: "Paused"
        case .unavailable: "Not live"
        }
    }

    private func relayout(keeping row: TurnRow?) {
        let anchor = Anchor(trace, clip: scroll.contentView, focus: row?.button ?? window?.firstResponder)
        trace.layoutRows(width: scroll.contentSize.width)
        restore(anchor)
    }

    private func restore(_ anchor: Anchor?) {
        let clip = scroll.contentView
        let limit = max(0, trace.frame.height - clip.bounds.height)
        var y = clip.bounds.minY
        if let anchor, !anchor.followsEnd, let row = trace.rows[anchor.key] {
            y = row.frame.minY - anchor.offset
        } else if anchor == nil || anchor?.followsEnd == true {
            y = limit
        }
        clip.scroll(to: CGPoint(x: 0, y: min(max(0, y), limit)))
        scroll.reflectScrolledClipView(clip)
    }

    private func relinkKeys() {
        let loop = keyLoop.filter(\.canBecomeKeyView)
        for (index, view) in loop.enumerated() { view.nextKeyView = loop[(index + 1) % loop.count] }
    }

    private func sizeCard(to size: CGSize) {
        cardSize = CGSize(width: min(640, max(320, size.width - 64)), height: max(320, size.height - 96))
    }
}

/// Takes keyboard focus whether or not Full Keyboard Access is on, like the rest of the dialog.
private final class FocusableButton: NSButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}

/// Where the reader is: the focused or expanded row in view, else the first row in view.
/// A reader resting at the end of a live turn keeps following it.
private struct Anchor {
    let key: String
    let offset: CGFloat
    let followsEnd: Bool

    @MainActor init?(_ trace: TurnTraceView, clip: NSClipView, focus: NSResponder?) {
        let visible = clip.bounds
        guard !trace.order.isEmpty else { return nil }
        let held = trace.order.first { row in
            row.frame.intersects(visible) && ((focus as? NSView)?.isDescendant(of: row) == true
                || row.step.map { trace.expanded.contains($0.key) } == true)
        }
        guard let row = held ?? trace.order.first(where: { $0.frame.maxY > visible.minY }),
            let key = row.step?.key else { return nil }
        self.key = key
        offset = row.frame.minY - visible.minY
        followsEnd = held == nil && visible.maxY >= trace.frame.height - 4
    }
}
