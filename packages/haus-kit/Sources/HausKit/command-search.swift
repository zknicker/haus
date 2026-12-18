import AppKit

/// Shared semantics of a command search. The editor keeps focus while arrows move a highlight over
/// the filtered rows. Hosts own the rows, their drawing and what activation does.
public enum KitCommandSearch {
    public enum Escape { case clear, close }

    /// A blank query matches every title.
    public static func matches(_ title: String, query: String) -> Bool {
        let query = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return query.isEmpty || title.localizedCaseInsensitiveContains(query)
    }

    /// The next highlighted row, wrapping at both ends. With none highlighted, down starts at the
    /// first row and up at the last.
    public static func step(_ step: Int, from highlighted: Int?, count: Int) -> Int? {
        guard count > 0 else { return nil }
        guard let highlighted else { return step > 0 ? 0 : count - 1 }
        return ((highlighted + step) % count + count) % count
    }

    /// Return runs the highlighted row, else the first match. No match consumes Return.
    public static func commit(highlighted: Int?, count: Int) -> Int? {
        highlighted ?? (count > 0 ? 0 : nil)
    }

    /// The first Escape clears a query or a moved highlight. The next one closes.
    public static func escape(query: String, moved: Bool) -> Escape {
        query.isEmpty && !moved ? .close : .clear
    }

    /// Link the field editor to the highlighted result as a combo box. Call once the row's
    /// accessibility element is current.
    @MainActor public static func link(_ editor: NSView?, rows: Int, selected: Any?) {
        editor?.setAccessibilityRole(.comboBox)
        editor?.setAccessibilityExpanded(rows > 0)
        editor?.setAccessibilityLinkedUIElements(selected.map { [$0] })
    }

    /// Hand a shared field editor back to the next field.
    @MainActor public static func unlink(_ editor: NSView?) {
        editor?.setAccessibilityRole(nil)
        editor?.setAccessibilityExpanded(false)
        editor?.setAccessibilityLinkedUIElements(nil)
    }
}
