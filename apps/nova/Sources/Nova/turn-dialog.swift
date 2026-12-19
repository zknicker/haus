import AppKit
import NovaClient

/// Live turn details for an Agent engaged in the chat. Journal updates land in place:
/// the row the reader is on stays where it was, and expanded evidence stays open.
@MainActor final class TurnDialog: SurfaceDialog {
    let follow: TurnFollow
    let scroll = NSScrollView()
    let trace = TurnTraceView(frame: .zero)
    let subtitle = NSTextField(labelWithString: "")
    let agentName: String
    let prompt: TurnStopPrompt
    let stopButton = DialogButton(title: "Stop Agent…", target: nil, action: nil)
    let startButton = DialogButton(title: "Start Agent", target: nil, action: nil)
    private(set) var done: NSButton!
    private(set) var applied = 0
    var stopping: Task<Void, Never>?
    var stopSettled = false
    var stopNotice: String?
    /// Set only by a Server-confirmed Stop from here, cleared by a confirmed Start.
    var agentStopped = false
    var starting: Task<Void, Never>?

    init(_ follow: TurnFollow, agentName: String) {
        self.follow = follow
        self.agentName = agentName
        prompt = TurnStopPrompt(agentName: agentName)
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
        done = DialogButton(title: "Done", target: self, action: #selector(close))
        done.bezelStyle = .push
        done.keyEquivalent = "\r"
        done.identifier = .init("dialog.done")
        done.setAccessibilityIdentifier("dialog.done")
        card.addSubview(done)
        stopButton.bezelStyle = .push
        stopButton.target = self
        stopButton.action = #selector(askToStop)
        stopButton.identifier = .init("turn.stop")
        stopButton.setAccessibilityIdentifier("turn.stop")
        stopButton.setAccessibilityLabel("Stop \(agentName)…")
        stopButton.setAccessibilityHelp("Asks first. Stopping ends the turn and clears queued messages in every chat")
        stopButton.isHidden = true
        card.addSubview(stopButton)
        configureStart()
        prompt.keep.target = self
        prompt.keep.action = #selector(keepRunning)
        prompt.confirm.target = self
        prompt.confirm.action = #selector(confirmStop)
        card.addSubview(prompt)
        trace.toggled = { [weak self] row in self?.relayout(keeping: row) }
        follow.changed = { [weak self] in self?.update() }
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(appHidden), name: NSApplication.didHideNotification, object: nil)
        center.addObserver(self, selector: #selector(appShown), name: NSApplication.didUnhideNotification, object: nil)
    }

    required init?(coder: NSCoder) { nil }

    override var keyLoop: [NSView] {
        isConfirmingStop ? [prompt.confirm, prompt.keep] : trace.toolButtons + [stopButton, startButton, done]
    }

    /// Escape while asking to stop keeps the Agent running and leaves the details open.
    override func cancelOperation(_ sender: Any?) {
        if isConfirmingStop { closeStopPrompt() } else { super.cancelOperation(sender) }
    }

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
        stopButton.sizeToFit()
        stopButton.frame = CGRect(x: 20, y: 14, width: stopButton.frame.width, height: stopButton.frame.height)
        startButton.sizeToFit()
        startButton.frame = CGRect(x: 20, y: 14, width: startButton.frame.width, height: startButton.frame.height)
        let opener = stopButton.isHidden ? startButton : stopButton
        let lead = opener.isHidden ? 20 : opener.frame.maxX + 12
        var footer = done.frame.maxY
        if isConfirmingStop {
            let height = prompt.height(for: size.width - 40)
            prompt.frame = CGRect(x: 20, y: 14, width: size.width - 40, height: height)
            status.frame = CGRect(x: 20, y: prompt.frame.maxY + 6, width: size.width - 40, height: 16)
            footer = status.isHidden ? prompt.frame.maxY : status.frame.maxY
        } else {
            let width = max(0, done.frame.minX - 12 - lead)
            let fit = status.cell?.cellSize(forBounds: CGRect(x: 0, y: 0, width: width, height: 64)).height ?? 16
            let height = min(48, max(16, ceil(fit)))
            status.frame = CGRect(x: lead, y: height > 16 ? 14 : done.frame.midY - 8, width: width, height: height)
            footer = max(footer, status.isHidden ? 0 : status.frame.maxY)
        }
        let frame = CGRect(x: 8, y: footer + 10, width: size.width - 16,
                           height: max(40, size.height - 72 - footer - 10))
        if scroll.frame != frame {
            scroll.frame = frame
            relayout(keeping: nil)
        }
    }

    override func validateSession() {
        super.validateSession()
        guard let host, window != nil else { return dismiss() }
        let offered = isConfirmingStop || !stopButton.isHidden
        if subtitle.stringValue != agentName + " · " + linkLabel ||
            (!stopSettled && stopping == nil && offered != host.client.canStop(follow))
            || startButton.isHidden == offersStart { update() }
    }

    func update() {
        subtitle.stringValue = agentName + " · " + linkLabel
        subtitle.setAccessibilityLabel(subtitle.stringValue)
        let offered = (stopButton.isHidden, startButton.isHidden, isConfirmingStop)
        let focused = window?.firstResponder
        let promptClosed = refreshStop()
        startButton.isHidden = !offersStart
        let lost = [stopButton, startButton].contains { $0 === focused && $0.isHidden } && !isConfirmingStop
        let refocus = promptClosed || lost
        if let stopNotice {
            show(stopNotice)
        } else if follow.missing {
            show("This turn has no recorded activity yet.")
        } else if follow.readFailed {
            show("Turn activity is unavailable right now.")
        } else {
            show(nil)
        }
        needsLayout = true
        if offered != (stopButton.isHidden, startButton.isHidden, isConfirmingStop) { relinkKeys() }
        if refocus { window?.makeFirstResponder(done) }
        let anchor = Anchor(trace, clip: scroll.contentView, focus: window?.firstResponder)
        let before = trace.order.map { $0.step?.key }
        trace.apply(follow.steps, width: scroll.contentSize.width)
        if before != trace.order.map({ $0.step?.key }) { relinkKeys() }
        restore(anchor)
        applied += 1
    }

    private var linkLabel: String {
        if let status = follow.journal?.status, status != .running { return status.rawValue.capitalized }
        return switch follow.link {
        case .connecting: "Connecting…"
        case .live: host?.client.isRunning(follow) == true ? "Live" : "Turn history"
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

    func relinkKeys() {
        let loop = keyLoop.filter(\.canBecomeKeyView)
        for (index, view) in loop.enumerated() { view.nextKeyView = loop[(index + 1) % loop.count] }
    }

    private func sizeCard(to size: CGSize) {
        cardSize = CGSize(width: min(640, max(320, size.width - 64)), height: max(320, size.height - 96))
    }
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
