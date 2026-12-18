import AppKit
import HausKit
import NovaClient

extension AgentBlock {
    /// An Agent's message in authored order: rendered prose, and one placeholder line per visual or page.
    @MainActor static func compose(_ message: TranscriptEntry, markdown: @MainActor (String) -> NSAttributedString) -> NSAttributedString {
        let source = message.content.isEmpty ? "\u{200b}" : message.content
        let segments = AgentHtmlFences.split(message.content)
        guard segments.contains(where: { if case .text = $0 { false } else { true } }) else { return markdown(source) }
        var author: String?
        if case .agent(let id, _) = message.author { author = id }
        let id = message.id ?? message.nonce
        let text = NSMutableAttributedString()
        var ordinal = 0
        for segment in segments {
            let piece: NSAttributedString
            switch segment {
            case .text(let prose):
                let trimmed = prose.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !trimmed.isEmpty else { continue }
                piece = markdown(trimmed)
            case .visual(let html, let title, _):
                guard !html.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue }
                ordinal += 1
                piece = placeholder(.init(key: "\(id)/\(ordinal)", kind: .visual(html: html, title: title), authorAgentID: author))
            case .page(let page):
                ordinal += 1
                piece = placeholder(.init(key: "\(id)/\(ordinal)", kind: .page(page), authorAgentID: author))
            }
            if text.length > 0 {
                text.append(NSAttributedString(string: "\n", attributes: [.font: NSFont.systemFont(ofSize: KitMetrics.bodySize)]))
            }
            text.append(piece)
        }
        return text.length == 0 ? markdown(source) : text
    }

    private static func placeholder(_ block: AgentBlock) -> NSAttributedString {
        NSAttributedString(string: "\u{200b}", attributes: [.agentBlock: block, .font: NSFont.systemFont(ofSize: 1)])
    }
}
