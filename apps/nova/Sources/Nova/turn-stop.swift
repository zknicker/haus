import AppKit
import NovaClient

/// Asks before stopping the Agent behind live turn details. Opening it sends nothing: only
/// the explicit Stop button does, and Return or Escape keeps the Agent running.
@MainActor final class TurnStopPrompt: NSView {
    let message = NSTextField(wrappingLabelWithString: "")
    let keep = DialogButton(title: "Keep Running", target: nil, action: nil)
    let confirm = DialogButton(title: "Stop Agent", target: nil, action: nil)

    override var isFlipped: Bool { true }

    init(agentName: String) {
        super.init(frame: .zero)
        isHidden = true
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        setAccessibilityLabel("Stop \(agentName)?")
        message.stringValue = "Stop \(agentName)? This also stops child Task agents and clears queued messages "
            + "in every chat. New messages won’t reach stopped Agents until you start them again."
        message.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        message.textColor = .labelColor
        message.isSelectable = false
        keep.bezelStyle = .push
        keep.keyEquivalent = "\r"
        keep.identifier = .init("turn.stop.keep")
        keep.setAccessibilityIdentifier("turn.stop.keep")
        keep.setAccessibilityLabel("Keep \(agentName) running")
        confirm.bezelStyle = .push
        confirm.keyEquivalent = ""
        confirm.hasDestructiveAction = true
        confirm.identifier = .init("turn.stop.confirm")
        confirm.setAccessibilityIdentifier("turn.stop.confirm")
        confirm.setAccessibilityLabel("Stop \(agentName)")
        confirm.setAccessibilityHelp(message.stringValue)
        for view in [message, confirm, keep] { addSubview(view) }
    }

    required init?(coder: NSCoder) { nil }

    func height(for width: CGFloat) -> CGFloat {
        let bounds = CGRect(x: 0, y: 0, width: width, height: .greatestFiniteMagnitude)
        return ceil(message.cell?.cellSize(forBounds: bounds).height ?? 16) + 10 + 24
    }

    override func layout() {
        super.layout()
        let width = bounds.width
        let text = height(for: width) - 34
        message.frame = CGRect(x: 0, y: 0, width: width, height: text)
        keep.sizeToFit()
        confirm.sizeToFit()
        let keepWidth = max(80, keep.frame.width)
        keep.frame = CGRect(x: width - keepWidth, y: text + 10, width: keepWidth, height: keep.frame.height)
        let confirmWidth = max(80, confirm.frame.width)
        confirm.frame = CGRect(x: keep.frame.minX - 12 - confirmWidth, y: text + 10,
                               width: confirmWidth, height: confirm.frame.height)
    }

    override func accessibilityChildren() -> [Any]? { [message, confirm, keep] }
}

extension TurnDialog {
    var isConfirmingStop: Bool { !prompt.isHidden }

    /// Offers Stop only to someone the Server lets stop, while this run still runs and no
    /// stop from here is in flight or settled. A prompt whose run ended closes unsent;
    /// the answer says whether it held focus.
    func refreshStop() -> Bool {
        let client = host?.client
        var refocus = false
        if isConfirmingStop, stopping == nil, client?.canStop(follow) != true {
            stopNotice = "This turn is no longer available to stop. Nothing was sent."
            refocus = hidePrompt()
        }
        stopButton.isHidden = !(client?.canStop(follow) == true) || isConfirmingStop || stopSettled || stopping != nil
        return refocus
    }

    @objc func askToStop() {
        guard !isConfirmingStop, stopping == nil, host?.client.canStop(follow) == true else { return update() }
        prompt.isHidden = false
        stopButton.isHidden = true
        done.isHidden = true
        done.keyEquivalent = ""
        stopNotice = nil
        update()
        layoutSubtreeIfNeeded()
        relinkKeys()
        window?.makeFirstResponder(prompt.keep)
        NSAccessibility.post(element: self, notification: .announcementRequested, userInfo: [
            .announcement: prompt.message.stringValue,
            .priority: NSAccessibilityPriorityLevel.high.rawValue,
        ])
    }

    @objc func keepRunning() { closeStopPrompt() }

    @objc func confirmStop() {
        guard isConfirmingStop, stopping == nil, let client = host?.client else { return }
        stopNotice = "Stopping \(agentName)…"
        let follow = follow
        stopping = Task { [weak self] in
            guard !Task.isCancelled else { return }
            let outcome = await client.stopAgent(of: follow)
            guard let self, !Task.isCancelled, self.window != nil else { return }
            self.stopping = nil
            self.settle(outcome)
        }
        closeStopPrompt()
    }

    /// Closes the question and returns focus to the footer.
    func closeStopPrompt() {
        guard isConfirmingStop else { return }
        let hadFocus = hidePrompt()
        update()
        layoutSubtreeIfNeeded()
        relinkKeys()
        if hadFocus { window?.makeFirstResponder(stopButton.isHidden ? done : stopButton) }
    }

    /// Hides the question; the answer says whether focus sat in it.
    private func hidePrompt() -> Bool {
        let responder = window?.firstResponder
        let hadFocus = responder === window || (responder as? NSView)?.isDescendant(of: prompt) == true
        prompt.isHidden = true
        done.isHidden = false
        done.keyEquivalent = "\r"
        return hadFocus
    }

    private func settle(_ outcome: TurnStopOutcome) {
        switch outcome {
        case .stopping:
            stopSettled = true
            agentStopped = true
            stopNotice = "Stopping \(agentName). Its queued messages in every chat were cleared."
        case .stopped:
            stopSettled = true
            agentStopped = true
            stopNotice = "\(agentName) is stopped. Its queued messages in every chat were cleared."
        case .inactive: stopNotice = "This turn is no longer available to stop. Nothing was sent."
        case .denied(let reason):
            stopSettled = true
            stopNotice = reason
        case .unconfirmed:
            stopSettled = true
            stopNotice = "Couldn’t confirm Stop. Check \(agentName)’s profile and any child Tasks."
        }
        update()
    }
}
