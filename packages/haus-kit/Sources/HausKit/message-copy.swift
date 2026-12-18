import AppKit

extension MessageActions {
    func placeCopyButton(on button: NSButton) {
        copyButton.place(in: self, at: button.frame, palette: Palette(self))
        copyButton.motionAllowed = { [weak self] in self?.host?.motionAllowed == true }
        copyButton.changed = { [weak self, weak button] in
            guard let self else { return }
            button?.toolTip = copyButton.copied ? "Copied" : "Copy"
            host?.scheduleCopyMotion()
        }
        button.toolTip = copyButton.copied ? "Copied" : "Copy"
    }

    func copyText(_ text: String, isLink: Bool, from sender: NSButton, in host: any KitMessageHost) {
        let notice: String
        if modal {
            let board = clipboard()
            board.clearContents()
            let success = board.setString(text, forType: .string)
            notice = success ? (isLink ? "Link copied" : "Message copied") : "Could not copy"
            NSAccessibility.post(element: host, notification: .announcementRequested,
                userInfo: [.announcement: notice, .priority: NSAccessibilityPriorityLevel.medium.rawValue])
        } else {
            dismissCopyNotice()
            if copyButton.copyText(text, to: clipboard(), success: "Message copied") { return }
            notice = "Could not copy"
        }
        let anchor = convert(sender.frame, to: host)
        if modal { close() }
        let tip = KitAnchoredTooltip(notice, palette: Palette(self))
        tip.place(at: anchor, inside: host.bounds)
        host.addSubview(tip)
        copyNotice = tip
        KitOverlayMotion.enter(tip, from: tip.placementAnchor, scale: 0.9,
                               verticalOffset: tip.appearsBelow ? -4 : 4, animated: host.motionAllowed)
        noticeReset = Task { [weak self, weak tip] in
            try? await Task.sleep(for: .seconds(2))
            guard !Task.isCancelled, let tip else { return }
            KitOverlayMotion.exit(tip, toward: tip.placementAnchor, animated: self?.host?.motionAllowed == true)
        }
    }

    func resetCopy() {
        copyButton.clear()
        copyButton.removeFromSuperview()
        dismissCopyNotice()
    }

    private func dismissCopyNotice() {
        noticeReset?.cancel()
        noticeReset = nil
        copyNotice?.removeFromSuperview()
        copyNotice = nil
    }
}
