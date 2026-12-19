import AppKit
import HausKit

extension Parity {
    /// Pressing a Captain's name in the transcript types a real mention at the caret, keeps the
    /// draft around it, replaces an open `@` query, and undoes as one step.
    static func verifyAuthorMention(_ surface: Surface) throws {
        let transcript = surface.transcript
        let text = transcript.view.attributedString()
        var link: (index: Int, url: URL)?
        text.enumerateAttribute(.link, in: NSRange(location: 0, length: text.length)) { value, range, stop in
            guard let url = value as? URL, Transcript.mentionedAuthor(url) != nil else { return }
            link = (range.location, url)
            stop.pointee = true
        }
        guard let link, let agentID = Transcript.mentionedAuthor(link.url) else {
            throw Failure(reason: "No mention action on the Agent’s name")
        }
        let editor = surface.editor
        func fill(_ text: String, caret: Int) {
            editor.insertText(text, replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
            editor.breakUndoCoalescing()
            editor.setSelectedRange(NSRange(location: caret, length: 0))
        }
        let draft = editor.string
        let caret = editor.selectedRange()
        let prefix = (draft as NSString).substring(to: caret.location)
        let suffix = (draft as NSString).substring(from: caret.location)
        guard surface.window?.makeFirstResponder(transcript.view) == true else {
            throw Failure(reason: "Cannot focus the Agent name")
        }
        transcript.view.setSelectedRange(NSRange(location: link.index, length: 0))
        try chatKey(transcript.view, 36)
        let markdown = surface.mentions.markdown(from: editor)
        guard surface.window?.firstResponder === editor, markdown.hasPrefix(prefix + "[@"),
            markdown.hasSuffix(") " + suffix), ComposerMentionText.identities(in: editor).map(\.agentID) == [agentID],
            editor.selectedRange() == NSRange(location: editor.string.utf16.count - suffix.utf16.count, length: 0)
        else { throw Failure(reason: "Author name inserted \(markdown.debugDescription) at \(editor.selectedRange())") }
        editor.undoManager?.undo()
        guard editor.string == draft, editor.selectedRange() == caret else {
            throw Failure(reason: "Undoing an author mention left \(editor.string.debugDescription) at \(editor.selectedRange())")
        }

        fill("Ask @", caret: 5)
        transcript.view.clicked(onLink: link.url, at: link.index)
        let replaced = surface.mentions.markdown(from: editor)
        guard replaced.hasPrefix("Ask [@"), replaced.hasSuffix(") "), !replaced.contains("@["),
            ComposerMentionText.identities(in: editor).count == 1, !surface.mentions.isOpen
        else { throw Failure(reason: "Author name did not replace the open query: \(replaced.debugDescription)") }
        editor.undoManager?.undo()
        guard editor.string == "Ask @", editor.selectedRange() == NSRange(location: 5, length: 0)
        else { throw Failure(reason: "Undo lost the open mention query") }
        fill("", caret: 0)
        editor.undoManager?.removeAllActions()
    }
}
