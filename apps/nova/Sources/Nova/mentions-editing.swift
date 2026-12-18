import AppKit
import HausKit

extension Surface {
    func textDidBeginEditing(_ notification: Notification) {
        guard notification.object as? NSTextView === editor else { return }
        mentions.update(in: self)
    }

    func textDidEndEditing(_ notification: Notification) {
        guard notification.object as? NSTextView === editor else { return }
        mentions.close()
    }

    func textViewDidChangeSelection(_ notification: Notification) {
        guard notification.object as? NSTextView === editor else { return }
        mentions.update(in: self)
    }

    func textView(_ textView: NSTextView, shouldChangeTextIn range: NSRange, replacementString: String?) -> Bool {
        guard textView === editor, !mentions.replacing, let replacementString, !editor.hasMarkedText(),
            let storage = editor.textStorage, range.location != NSNotFound, NSMaxRange(range) <= storage.length
        else { return true }
        ComposerMentionText.resetTypingAttributes(in: editor)
        var target = ComposerMentionText.expanding(range, in: storage)
        let selection = editor.selectedRange()
        if replacementString.isEmpty, range.length == 1, selection.length == 0,
            selection.location == NSMaxRange(range), (storage.string as NSString).substring(with: range) == " ",
            let previous = ComposerMentionText.run(at: range.location - 1, in: storage)
        {
            target = NSUnionRange(target, previous)
        }
        guard target.length > 0, ComposerMentionText.containsChip(in: target, storage: storage) else { return true }
        mentions.replaceText(replacementString, in: target, editor: editor)
        return false
    }

    func textView(_ textView: NSTextView, willChangeSelectionFromCharacterRange previous: NSRange,
                  toCharacterRange next: NSRange) -> NSRange
    {
        guard textView === editor, !editor.hasMarkedText(), let storage = editor.textStorage,
            next.location != NSNotFound else { return next }
        if next.length > 0 { return ComposerMentionText.expanding(next, in: storage) }
        if let chip = ComposerMentionText.run(at: next.location, in: storage), chip.location < next.location {
            let location = previous.location > next.location ? chip.location : NSMaxRange(chip)
            return NSRange(location: location, length: 0)
        }
        return next
    }
}
