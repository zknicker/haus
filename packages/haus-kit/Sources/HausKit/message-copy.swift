import AppKit

extension MessageActions {
    func copyText(_ text: String, isLink: Bool, from sender: NSButton, in host: any KitMessageHost) {
        let board = clipboard()
        board.clearContents()
        let success = board.setString(text, forType: .string)
        let notice = success ? (isLink ? "Link copied" : "Message copied") : "Could not copy"
        resetCopy()
        if modal || !success {
            let anchor = convert(sender.frame, to: host)
            if modal { close() }
            let tip = KitAnchoredTooltip(notice, palette: Palette(self))
            tip.place(at: anchor, inside: host.bounds)
            host.addSubview(tip)
            copyNotice = tip
            KitOverlayMotion.enter(tip, from: tip.placementAnchor, scale: 0.9,
                                   verticalOffset: tip.appearsBelow ? -4 : 4, animated: host.motionAllowed)
        }
        NSAccessibility.post(element: host, notification: .announcementRequested,
            userInfo: [.announcement: notice, .priority: NSAccessibilityPriorityLevel.medium.rawValue])
        copyReset = Task { [weak self] in
            try? await Task.sleep(for: .seconds(2))
            guard !Task.isCancelled, let self else { return }
            copyReset = nil
            if let tip = copyNotice {
                KitOverlayMotion.exit(tip, toward: tip.placementAnchor, animated: self.host?.motionAllowed == true)
            }
            reposition()
        }
        reposition()
    }

    func resetCopy() {
        copyReset?.cancel()
        copyReset = nil
        copyNotice?.removeFromSuperview()
        copyNotice = nil
    }
}
