import Foundation

/// One ```page fence: a Drive `.html` file the Agent posted, shown as a card.
package struct PageFence: Hashable, Sendable {
    package let path: String
    package let revision: String?
    package let title: String?

    package var fileName: String { path.split(separator: "/").last.map(String.init) ?? path }
    package var displayTitle: String { title ?? fileName }
    package var detail: String { displayTitle == fileName ? "Page" : "Page · " + fileName }
}

/// An Agent's message in authored order: prose, inline visuals and page cards.
package enum AgentHtmlSegment: Hashable, Sendable {
    case text(String)
    case visual(html: String, title: String?, open: Bool)
    case page(PageFence)
}

/// Ports `splitVisualFences` and the web page-fence reader. Both fences open at a line start
/// or glued to prose; a tag inside another fenced block belongs to that block.
package enum AgentHtmlFences {
    package static func split(_ content: String) -> [AgentHtmlSegment] {
        guard content.contains("```visual") || content.contains("```page") else { return [.text(content)] }
        var segments: [AgentHtmlSegment] = []
        for piece in pages(content) {
            if case .text(let text) = piece { segments += visuals(text) } else { segments.append(piece) }
        }
        return segments.filter { if case .text(let text) = $0 { !text.isEmpty } else { true } }
    }

    static func pages(_ content: String) -> [AgentHtmlSegment] {
        guard content.contains("```page"), let expression = pageExpression else { return [.text(content)] }
        let source = content as NSString
        var pieces: [AgentHtmlSegment] = []
        var cursor = 0
        for match in expression.matches(in: content, range: NSRange(location: 0, length: source.length)) {
            guard let page = props(source.substring(with: match.range(at: 1))) else { continue }
            pieces.append(.text(source.substring(with: NSRange(location: cursor, length: match.range.location - cursor))))
            pieces.append(.page(page))
            cursor = NSMaxRange(match.range)
        }
        pieces.append(.text(source.substring(from: cursor)))
        return pieces
    }

    /// `widgetArtifactPropsSchema`: a confined relative `.html`/`.htm` path, optional revision and title.
    static func props(_ json: String) -> PageFence? {
        guard let data = json.data(using: .utf8),
            let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            Set(object.keys).isSubset(of: ["path", "revision", "title"]),
            let raw = object["path"] as? String else { return nil }
        let path = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let lowered = path.lowercased()
        guard (1...512).contains(path.count), !path.hasPrefix("/"), !path.contains("\\"),
            path.split(separator: "/", omittingEmptySubsequences: false).allSatisfy({ !$0.isEmpty && $0 != "." && $0 != ".." }),
            lowered.hasSuffix(".html") || lowered.hasSuffix(".htm") else { return nil }
        var revision: String?
        if let value = object["revision"] {
            guard let id = value as? String, id.wholeMatch(of: /[A-Za-z0-9_-]{1,128}/) != nil else { return nil }
            revision = id
        }
        var title: String?
        if let value = object["title"] {
            guard let text = (value as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
                (1...120).contains(text.count) else { return nil }
            title = text
        }
        return PageFence(path: path, revision: revision, title: title)
    }

    private static let pageExpression = try? NSRegularExpression(
        pattern: #"```page[^\S\r\n]*\r?\n([\s\S]*?)\r?\n?[ \t]*```"#)

    static func visuals(_ content: String) -> [AgentHtmlSegment] {
        let s = Array(content.unicodeScalars)
        var segments: [AgentHtmlSegment] = []
        var textStart = 0
        var cursor = 0
        var enclosing: (marker: Unicode.Scalar, length: Int)?
        while cursor <= s.count {
            let end = lineEnd(s, cursor)
            let startsLine = cursor == 0 || s[cursor - 1] == "\n"
            if let open = enclosing {
                if startsLine, let run = fenceRun(s, cursor, end), run.marker == open.marker, run.length >= open.length,
                    (run.end..<end).allSatisfy({ s[$0] == " " || s[$0] == "\t" || s[$0] == "\r" }) { enclosing = nil }
            } else if let opener = opener(s, cursor, end) {
                if opener > textStart { segments.append(.text(text(s, textStart, opener))) }
                let title = text(s, opener + tag.count, end).trimmingCharacters(in: .whitespacesAndNewlines)
                let (html, open, resume) = body(s, after: end)
                segments.append(.visual(html: html, title: title.isEmpty ? nil : title, open: open))
                textStart = resume
                cursor = resume
                continue
            } else if startsLine, let run = fenceRun(s, cursor, end) {
                enclosing = (run.marker, run.length)
            }
            cursor = end + 1
        }
        if textStart < s.count { segments.append(.text(text(s, textStart, s.count))) }
        return segments
    }

    private static let tag = Array("```visual".unicodeScalars)

    private static func opener(_ s: [Unicode.Scalar], _ from: Int, _ to: Int) -> Int? {
        var index = from
        while index + tag.count <= to {
            if (0..<tag.count).allSatisfy({ s[index + $0] == tag[$0] }) {
                let before: Unicode.Scalar = index == 0 ? "\n" : s[index - 1]
                let after = index + tag.count < to ? s[index + tag.count] : nil
                if before == "\n" || !(space(before) || before == "`"), after.map(space) ?? true { return index }
            }
            index += 1
        }
        return nil
    }

    private static func body(_ s: [Unicode.Scalar], after openerEnd: Int) -> (String, Bool, Int) {
        guard openerEnd < s.count else { return ("", true, s.count) }
        let start = openerEnd + 1
        var line = start
        while line <= s.count {
            let end = lineEnd(s, line)
            var index = line
            while index < end {
                guard s[index] == "`" else { index += 1; continue }
                var run = index
                while run < end, s[run] == "`" { run += 1 }
                if run - index >= 3, run == end || space(s[run]) {
                    let own = (line..<index).allSatisfy { space(s[$0]) }
                    return (text(s, start, own ? max(start, line - 1) : index), false, run)
                }
                index = run
            }
            line = end + 1
        }
        return (text(s, start, s.count), true, s.count)
    }

    private static func fenceRun(_ s: [Unicode.Scalar], _ from: Int, _ to: Int) -> (marker: Unicode.Scalar, length: Int, end: Int)? {
        var index = from
        while index < to, index - from < 3, s[index] == " " || s[index] == "\t" { index += 1 }
        guard index < to, s[index] == "`" || s[index] == "~" else { return nil }
        var end = index
        while end < to, s[end] == s[index] { end += 1 }
        return end - index >= 3 ? (s[index], end - index, end) : nil
    }

    private static func lineEnd(_ s: [Unicode.Scalar], _ from: Int) -> Int {
        var index = from
        while index < s.count, s[index] != "\n" { index += 1 }
        return index
    }

    private static func space(_ c: Unicode.Scalar) -> Bool { c == " " || c == "\t" || c == "\r" || c == "\n" }

    private static func text(_ s: [Unicode.Scalar], _ from: Int, _ to: Int) -> String {
        var view = String.UnicodeScalarView()
        view.append(contentsOf: s[from..<max(from, to)])
        return String(view)
    }
}
