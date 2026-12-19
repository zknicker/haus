import AppKit
import HausKit
import HausModels

enum ComposerMentionTrigger: Character {
    case person = "@"
    case project = "#"
    case skill = "$"

    init?(kind: MentionOptionKind?) {
        switch kind {
        case .agent, .user: self = .person
        case .chat: self = .project
        case .skill: self = .skill
        case nil: return nil
        }
    }
}

struct ComposerMentionQuery: Equatable {
    let range: NSRange
    let text: String
    let trigger: ComposerMentionTrigger

    @MainActor init?(in editor: KitEditor) {
        let selection = editor.selectedRange()
        let text = editor.string
        guard selection.length == 0, selection.location != NSNotFound,
            let beforeCaret = Range(NSRange(location: 0, length: selection.location), in: text)
        else { return nil }
        let before = text[beforeCaret]
        let start = before.lastIndex(where: \.isWhitespace).map { before.index(after: $0) } ?? before.startIndex
        let word = before[start...]
        guard let first = word.first, let trigger = ComposerMentionTrigger(rawValue: first),
            !word.dropFirst().contains(where: { ComposerMentionTrigger(rawValue: $0) != nil }) else { return nil }
        let range = NSRange(word.startIndex..<before.endIndex, in: text)
        if let storage = editor.textStorage, ComposerMentionText.run(at: range.location, in: storage) != nil {
            return nil
        }
        self.range = range
        self.text = String(word.dropFirst())
        self.trigger = trigger
    }

    func matches(_ option: MentionOption) -> Bool {
        guard ComposerMentionTrigger(kind: option.kind) == trigger else { return false }
        guard !text.isEmpty else { return true }
        return [option.label, option.insertText, option.id, option.description, option.sourceLabel, option.metadata?.userHandle]
            .compactMap { $0 }.joined(separator: " ").localizedCaseInsensitiveContains(text)
    }
}

@MainActor enum ComposerMentionText {
    private static let key = NSAttributedString.Key("HausNovaComposerMention")
    private static let link = try? NSRegularExpression(pattern: #"\[([@#$][^\]\n]+)\]\(((?:agent|user|chat|skill)://[^)\s]+)\)"#)

    private final class Chip: NSObject {
        let visible: String
        let markdown: String
        let identity: ComposerMentionIdentity

        init(visible: String, markdown: String, identity: ComposerMentionIdentity) {
            self.visible = visible
            self.markdown = markdown
            self.identity = identity
        }
    }

    static func markdown(from editor: KitEditor) -> String {
        guard let storage = editor.textStorage else { return editor.string }
        var result = ""
        let text = storage.string as NSString
        storage.enumerateAttribute(key, in: NSRange(location: 0, length: storage.length)) { value, range, _ in
            let visible = text.substring(with: range)
            if let chip = value as? Chip, visible.utf8.elementsEqual(chip.visible.utf8) {
                result += chip.markdown
            } else {
                result += visible
            }
        }
        return result
    }

    static func identities(in editor: KitEditor) -> [ComposerMentionIdentity] {
        guard let storage = editor.textStorage else { return [] }
        var identities: [ComposerMentionIdentity] = []
        let text = storage.string as NSString
        storage.enumerateAttribute(key, in: NSRange(location: 0, length: storage.length)) { value, range, _ in
            guard let chip = value as? Chip,
                text.substring(with: range).utf8.elementsEqual(chip.visible.utf8) else { return }
            identities.append(chip.identity)
        }
        return identities
    }

    static func restore(_ value: String, in editor: KitEditor, resetHistory: Bool, avatars: ComposerMentionAvatars) {
        guard !markdown(from: editor).utf8.elementsEqual(value.utf8) || resetHistory || editor.hasMarkedText() else {
            return
        }
        guard let storage = editor.textStorage, let link else {
            editor.replaceContent(value, resetHistory: resetHistory)
            return
        }
        let raw = value as NSString
        let replacement = NSMutableAttributedString(attributedString: plain(value, in: editor))
        let matches = link.matches(in: value, range: NSRange(location: 0, length: raw.length))
        for match in matches.reversed() {
            let label = raw.substring(with: match.range(at: 1))
            let target = raw.substring(with: match.range(at: 2))
            let identity = ComposerMentionIdentity(id: target, name: displayLabel(label))
            guard let trigger = ComposerMentionTrigger(kind: identity.kind), label.first == trigger.rawValue else {
                continue
            }
            replacement.replaceCharacters(in: match.range, with: attributed(
                identity, markdown: raw.substring(with: match.range), in: editor, avatars: avatars))
        }
        editor.unmarkText()
        storage.setAttributedString(replacement)
        editor.setSelectedRange(NSRange(location: storage.length, length: 0))
        editor.undoManager?.removeAllActions()
        editor.needsDisplay = true
        resetTypingAttributes(in: editor)
    }

    static func preview(_ value: String) -> String {
        guard let link else { return value }
        let result = NSMutableString(string: value)
        let matches = link.matches(in: value, range: NSRange(location: 0, length: result.length))
        for match in matches.reversed() {
            let label = result.substring(with: match.range(at: 1))
            result.replaceCharacters(in: match.range, with: displayLabel(label))
        }
        return result as String
    }

    static func insertion(_ option: MentionOption, replacing range: NSRange, in editor: KitEditor,
                          avatars: ComposerMentionAvatars) -> NSAttributedString
    {
        guard let trigger = ComposerMentionTrigger(kind: option.kind) else { return plain(option.insertText, in: editor) }
        let identity = ComposerMentionIdentity(id: option.id, name: option.kind == .skill ? option.insertText : option.label)
        return insertion(identity, trigger: trigger, replacing: range, in: editor, avatars: avatars)
    }

    static func insertion(_ identity: ComposerMentionIdentity, trigger: ComposerMentionTrigger,
                          replacing range: NSRange, in editor: KitEditor, avatars: ComposerMentionAvatars) -> NSAttributedString
    {
        let label = String(trigger.rawValue) + identity.name
        let wireLabel = label.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "[", with: "&#91;")
            .replacingOccurrences(of: "]", with: "&#93;")
            .components(separatedBy: .newlines).joined(separator: " ")
        let markdown = "[\(wireLabel)](\(identity.id))"
        let replacement = NSMutableAttributedString(attributedString: attributed(
            identity, markdown: markdown, in: editor, avatars: avatars))
        let suffix = (editor.string as NSString).substring(from: NSMaxRange(range))
        if suffix.first?.isWhitespace != true {
            replacement.append(plain(" ", in: editor))
        }
        return replacement
    }

    static func run(at index: Int, in storage: NSTextStorage) -> NSRange? {
        guard index >= 0, index < storage.length else { return nil }
        var range = NSRange()
        let attribute = storage.attribute(key, at: index, longestEffectiveRange: &range,
                                          in: NSRange(location: 0, length: storage.length))
        return attribute != nil ? range : nil
    }

    static func expanding(_ range: NSRange, in storage: NSTextStorage) -> NSRange {
        guard range.length > 0 else { return range }
        var result = range
        for index in [range.location, NSMaxRange(range) - 1] {
            if let chip = run(at: index, in: storage) { result = NSUnionRange(result, chip) }
        }
        return result
    }

    static func resetTypingAttributes(in editor: KitEditor) {
        if editor.typingAttributes[key] != nil || editor.typingAttributes[.attachment] != nil {
            editor.typingAttributes = plainAttributes(in: editor)
        }
    }

    static func containsChip(in range: NSRange, storage: NSTextStorage) -> Bool {
        var found = false
        storage.enumerateAttribute(key, in: range) { value, _, stop in
            if value != nil { found = true; stop.pointee = true }
        }
        return found
    }

    static func plain(_ value: String, in editor: KitEditor) -> NSAttributedString {
        NSAttributedString(string: value, attributes: plainAttributes(in: editor))
    }

    private static func attributed(_ identity: ComposerMentionIdentity, markdown: String, in editor: KitEditor,
                                   avatars: ComposerMentionAvatars) -> NSAttributedString
    {
        let avatar = NSTextAttachment()
        avatars.prepare(identity, in: editor)
        avatar.attachmentCell = ComposerMentionAvatarCell(identity, avatars: avatars)
        let result = NSMutableAttributedString(attachment: avatar)
        result.addAttributes(plainAttributes(in: editor), range: NSRange(location: 0, length: result.length))
        result.append(NSAttributedString(string: identity.name, attributes: [
            .paragraphStyle: editor.defaultParagraphStyle ?? NSParagraphStyle.default,
            .font: NSFont.systemFont(ofSize: editor.font?.pointSize ?? KitMetrics.bodySize, weight: .semibold),
            .foregroundColor: identity.kind == .skill ? NSColor.systemPurple
                : identity.kind == .agent ? NSColor.linkColor : editor.textColor ?? NSColor.textColor,
            .underlineStyle: NSUnderlineStyle.single.rawValue | NSUnderlineStyle.patternDot.rawValue,
        ]))
        result.addAttribute(key, value: Chip(visible: result.string, markdown: markdown, identity: identity),
                            range: NSRange(location: 0, length: result.length))
        return result
    }

    private static func displayLabel(_ label: String) -> String {
        label.replacingOccurrences(of: "&#91;", with: "[")
            .replacingOccurrences(of: "&#93;", with: "]")
            .replacingOccurrences(of: "&amp;", with: "&")
    }

    private static func plainAttributes(in editor: KitEditor) -> [NSAttributedString.Key: Any] {
        [.font: editor.font ?? NSFont.systemFont(ofSize: KitMetrics.bodySize),
         .paragraphStyle: editor.defaultParagraphStyle ?? NSParagraphStyle.default,
         .foregroundColor: editor.textColor ?? NSColor.textColor]
    }
}
