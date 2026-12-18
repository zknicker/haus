import AppKit
import NovaClient

/// One line of a comparison between two revisions of a text file.
struct RevisionLine: Equatable {
    enum Kind { case same, removed, added }
    let kind: Kind
    let text: String

    /// Lines in reading order: each removal sits before the line that replaced it.
    static func compare(_ old: String, _ new: String) -> [RevisionLine] {
        let before = lines(old), after = lines(new)
        var removed = Set<Int>(), inserted = Set<Int>()
        for change in after.difference(from: before) {
            switch change {
            case .remove(let offset, _, _): removed.insert(offset)
            case .insert(let offset, _, _): inserted.insert(offset)
            }
        }
        var result: [RevisionLine] = []
        var (i, j) = (0, 0)
        while i < before.count || j < after.count {
            if i < before.count, removed.contains(i) {
                result.append(.init(kind: .removed, text: before[i]))
                i += 1
            } else if j < after.count, inserted.contains(j) {
                result.append(.init(kind: .added, text: after[j]))
                j += 1
            } else {
                if j < after.count { result.append(.init(kind: .same, text: after[j])) }
                i += 1
                j += 1
            }
        }
        return result
    }

    private static func lines(_ text: String) -> [String] {
        text.isEmpty ? [] : text.split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
    }
}

/// The read-only, selectable region a comparison prints into. Removed lines read with a
/// leading minus and added lines with a plus, so the meaning does not rest on color.
@MainActor final class RevisionChanges: NSScrollView {
    let text = NSTextView()
    private(set) var lines: [RevisionLine] = []

    init() {
        super.init(frame: .zero)
        hasVerticalScroller = true
        autohidesScrollers = true
        borderType = .lineBorder
        drawsBackground = false
        text.isEditable = false
        text.isSelectable = true
        text.drawsBackground = false
        text.textContainerInset = CGSize(width: 6, height: 6)
        text.isVerticallyResizable = true
        text.autoresizingMask = [.width]
        text.textContainer?.widthTracksTextView = true
        text.identifier = .init("revisions.changes")
        text.setAccessibilityIdentifier("revisions.changes")
        documentView = text
        show(placeholder: "Select a revision and compare it with the one before.")
    }

    required init?(coder: NSCoder) { nil }

    override func tile() {
        super.tile()
        text.minSize = CGSize(width: 0, height: contentSize.height)
        text.maxSize = CGSize(width: CGFloat.greatestFiniteMagnitude, height: .greatestFiniteMagnitude)
        if text.frame.width != contentSize.width { text.frame.size.width = contentSize.width }
    }

    func show(placeholder: String) {
        lines = []
        text.textStorage?.setAttributedString(NSAttributedString(string: placeholder, attributes: [
            .font: NSFont.systemFont(ofSize: NSFont.smallSystemFontSize),
            .foregroundColor: NSColor.secondaryLabelColor,
        ]))
        text.setAccessibilityLabel("Changes")
    }

    func show(_ lines: [RevisionLine], from older: String, to newer: String) {
        self.lines = lines
        let font = NSFont.monospacedSystemFont(ofSize: NSFont.smallSystemFontSize, weight: .regular)
        let output = NSMutableAttributedString()
        for (index, line) in lines.enumerated() {
            let style: (mark: String, color: NSColor) = switch line.kind {
            case .same: ("  ", .secondaryLabelColor)
            case .removed: ("− ", .systemRed)
            case .added: ("+ ", .systemGreen)
            }
            output.append(NSAttributedString(
                string: style.mark + line.text + (index == lines.count - 1 ? "" : "\n"),
                attributes: [.font: font, .foregroundColor: style.color]))
        }
        if lines.isEmpty {
            output.append(NSAttributedString(string: "No changes", attributes: [.font: font, .foregroundColor: NSColor.secondaryLabelColor]))
        }
        text.textStorage?.setAttributedString(output)
        text.scroll(.zero)
        text.setAccessibilityLabel("Changes from \(older) to \(newer)")
    }
}

extension FileRevision {
    var title: String { "Revision \(number)" }

    @MainActor func detail(current: Bool, in client: Conversation) -> String {
        let who: String = switch author {
        case .user(let id): id == client.viewerID ? "You" : "A member"
        case .agent(let id): client.agentName(id) ?? "A Captain"
        case .haus: "Haus"
        }
        var parts = [who]
        if let date = Self.parse(updatedAt) {
            parts.append(date.formatted(.dateTime.month(.abbreviated).day().hour().minute()))
        }
        if current { parts.append("Current") }
        return parts.joined(separator: " · ")
    }

    private static func parse(_ value: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return fractional.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }
}
