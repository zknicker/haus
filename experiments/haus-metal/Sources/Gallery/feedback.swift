import AppKit

enum SaveNotice: Int32 {
    case dismissed = 0, saving = 21, saved, failed, dismissedPending

    var pending: Bool { self == .saving || self == .dismissedPending }
}

extension Command {
    var dismissesFeedbackToast: Bool {
        action == .notice && value == SaveNotice.dismissed.rawValue
    }
}

extension Scene {
    var feedbackToast: Command? {
        guard story == .story61_feedback, state.variant == 0,
            controls.contains(where: \.dismissesFeedbackToast)
        else { return nil }
        return items.last { $0.type == .card }
    }

    func cancelNotice() {
        transientNotice?.invalidate()
        transientNotice = nil
        noticeRemaining = nil
    }

    /// Pauses a timed save result while the pointer or keyboard focus is on its toast, then resumes the rest.
    func holdNotice() {
        guard let timer = transientNotice, timer.isValid else { return }
        let held = feedbackToast.map { toast in
            let close = controls.first(where: \.dismissesFeedbackToast)
            let area = toast.bounds.union(close?.bounds ?? .null)
            return pointer.map(area.contains) == true || focused?.dismissesFeedbackToast == true
        } ?? false
        if held, noticeRemaining == nil {
            noticeRemaining = max(0, timer.fireDate.timeIntervalSinceNow)
            timer.fireDate = .distantFuture
        } else if !held, let left = noticeRemaining {
            timer.fireDate = Date(timeIntervalSinceNow: left)
            noticeRemaining = nil
        }
    }
}

extension GalleryView {
    func handleFeedbackAction(_ item: Command) -> Bool {
        guard item.action == .notice, scene.story == .story61_feedback, scene.state.variant == 0,
            let request = SaveNotice(rawValue: item.value),
            let current = SaveNotice(rawValue: scene.state.notice)
        else { return false }
        switch request {
        case .saving:
            guard !current.pending else { return true }
            scene.showNotice(request.rawValue, timeout: nil)
        case .saved, .failed:
            guard current.pending else { return true }
            scene.showNotice(request.rawValue, onExpire: { [weak self] in self?.dismissFeedbackToast() })
        case .dismissed:
            dismissFeedbackToast()
            return true
        case .dismissedPending:
            return false
        }
        restoreFeedbackFocus()
        if let toast = scene.feedbackToast {
            let labels = scene.items.filter { $0.type == .text && toast.bounds.contains($0.bounds) }.map(\.title)
            if let title = labels.first {
                let detail = labels.dropFirst().joined(separator: " ")
                announce(detail.isEmpty ? title : title + ". " + detail)
            }
        }
        return true
    }

    private func dismissFeedbackToast() {
        guard let current = SaveNotice(rawValue: scene.state.notice), scene.feedbackToast != nil else { return }
        let next: SaveNotice = current.pending ? .dismissedPending : .dismissed
        scene.showNotice(next.rawValue, timeout: nil)
        restoreFeedbackFocus()
    }

    private func restoreFeedbackFocus() {
        guard scene.focus == nil else { return }
        focus(scene.controls.first { $0.action == .notice && $0.value == SaveNotice.saving.rawValue },
            presentsTooltip: false)
    }
}
