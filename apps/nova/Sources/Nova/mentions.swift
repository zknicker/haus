import AppKit
import HausKit
import HausModels

@MainActor final class ComposerMentions {
    private let menu = ComposerMentionMenu()
    private let avatars = ComposerMentionAvatars()
    private weak var surface: Surface?
    private var anchor: CGRect?
    private var chatID: String?
    private var query: ComposerMentionQuery?
    private var dismissed: ComposerMentionQuery?
    private var roster: [MentionOption]?
    private var skillRead: Task<Void, Never>?
    private var skillScope: [String]?
    private var skills: [MentionOption]?
    private var optionRows: [Int: MentionOption] = [:]
    private var activeRow: Int?
    private(set) var replacing = false

    var isOpen: Bool { !menu.isHidden }
    var overlay: NSView { menu }
    var selectedOption: MentionOption? { activeRow.flatMap { optionRows[$0] } }
    var buttons: [NSButton] { menu.buttons }

    func install(in surface: Surface) {
        self.surface = surface
        avatars.surface = surface
        surface.addSubview(menu, positioned: .above, relativeTo: surface.editorScroll)
    }

    func align(in surface: Surface, anchor: CGRect?) {
        self.anchor = anchor
        update(in: surface)
    }

    func move(to box: CGRect, in surface: Surface) {
        guard let previous = anchor, previous != box else { return }
        anchor = box
        guard isOpen else { return }
        if previous.width == box.width && box.minY > menu.frame.height {
            menu.frame.origin.y += box.minY - previous.minY
        } else {
            menu.place(anchor: box, viewport: surface.bounds, palette: Palette(surface.scene))
        }
    }

    func markdown(from editor: KitEditor) -> String { ComposerMentionText.markdown(from: editor) }

    func restore(_ text: String, in editor: KitEditor, resetHistory: Bool) {
        ComposerMentionText.restore(text, in: editor, resetHistory: resetHistory, avatars: avatars)
    }

    func update(in surface: Surface) {
        let editor = surface.editor
        guard !replacing else { return }
        let switched = chatID != surface.editingChat
        if switched {
            close()
            chatID = surface.editingChat
        }
        let options = surface.client.mentionOptions
        let rosterChanged = roster != options
        if rosterChanged || switched {
            roster = options
            for identity in ComposerMentionText.identities(in: editor) { avatars.prepare(identity, in: editor) }
            editor.needsDisplay = true
        }
        guard let anchor, surface.commands.isHidden, surface.viewer.isHidden, !surface.actions.modal,
            surface.window?.firstResponder === editor, surface.editingChat != nil,
            surface.editingChat == surface.client.chatID, !editor.hasMarkedText(),
            let active = ComposerMentionQuery(in: editor)
        else { return close() }
        ComposerMentionText.resetTypingAttributes(in: editor)
        guard active != dismissed else { return }
        dismissed = nil
        let previousScope = skillScope
        let suggestions = suggestions(for: active, in: surface)
        let rebuild = query != active || rosterChanged || previousScope != skillScope || !isOpen
        if rebuild {
            query = active
            rebuildRows(query: active, options: suggestions)
        }
        menu.place(anchor: anchor, viewport: surface.bounds, palette: Palette(surface.scene))
        menu.select(activeRow, reveal: rebuild)
    }

    func close() {
        menu.isHidden = true
        query = nil
        dismissed = nil
        closeSkillSuggestions()
    }

    func handleKey(_ event: NSEvent, in surface: Surface) -> Bool {
        guard !surface.editor.hasMarkedText(), surface.commands.isHidden, surface.viewer.isHidden else { return false }
        let modifiers = event.modifierFlags.intersection([.command, .control, .option, .shift])
        if event.keyCode == 53, modifiers.isEmpty, let current = query {
            close()
            dismissed = current
            return true
        }
        guard isOpen, let activeRow else { return false }
        if modifiers.isEmpty, [125, 126].contains(event.keyCode) {
            let rows = optionRows.keys.sorted()
            guard let index = rows.firstIndex(of: activeRow) else { return false }
            let direction = event.keyCode == 125 ? 1 : -1
            self.activeRow = rows[(index + direction + rows.count) % rows.count]
            menu.select(self.activeRow, reveal: true)
            return true
        }
        let returnKey = modifiers.isEmpty && [36, 76].contains(event.keyCode)
        let tabKey = event.keyCode == 48 && modifiers.subtracting(.shift).isEmpty
        if returnKey || tabKey {
            return choose(activeRow)
        }
        return false
    }

    /// Inserts an option at the caret the way choosing it from the menu does. It replaces an open
    /// `@` query or the selection, keeps the rest of the draft, and undoes as one step.
    func insert(_ identity: ComposerMentionIdentity, in surface: Surface) {
        let editor = surface.editor
        guard !replacing, let storage = editor.textStorage else { return }
        if editor.hasMarkedText() { editor.unmarkText() }
        let selection = editor.selectedRange()
        guard selection.location != NSNotFound, NSMaxRange(selection) <= storage.length else { return }
        let active = ComposerMentionQuery(in: editor).flatMap { $0.trigger == .person ? $0 : nil }
        let range = active?.range ?? ComposerMentionText.expanding(selection, in: storage)
        close()
        let value = NSMutableAttributedString(attributedString: ComposerMentionText.insertion(
            identity, trigger: .person, replacing: range, in: editor, avatars: avatars))
        if active == nil, range.location > 0 {
            let unit = (storage.string as NSString).character(at: range.location - 1)
            let spaced = Unicode.Scalar(unit).map(CharacterSet.whitespacesAndNewlines.contains) ?? false
            if !spaced { value.insert(ComposerMentionText.plain(" ", in: editor), at: 0) }
        }
        // A transcript link can activate while the composer’s typing group is open.
        // Split only the automatic outer group here, never during replay or menu edits.
        editor.breakUndoCoalescing()
        if let undo = editor.undoManager, undo.groupsByEvent, undo.groupingLevel == 1,
            !undo.isUndoing, !undo.isRedoing {
            undo.endUndoGrouping()
            undo.beginUndoGrouping()
        }
        replace(value, in: range, editor: editor)
    }

    func replaceText(_ value: String, in range: NSRange, editor: KitEditor) {
        replace(ComposerMentionText.plain(value, in: editor), in: range, editor: editor)
    }

    private func suggestions(for query: ComposerMentionQuery, in surface: Surface) -> [MentionOption]? {
        guard query.trigger == .skill else {
            closeSkillSuggestions()
            return roster
        }
        let available = Set((roster ?? []).compactMap { option in
            ComposerMentionIdentity(id: option.id, name: option.label).agentID
        })
        let linked = Set(ComposerMentionText.identities(in: surface.editor).compactMap(\.agentID))
        let eligible = available.isEmpty ? linked : linked.intersection(available)
        let scope = (eligible.isEmpty ? available : eligible).sorted()
        if scope != skillScope {
            closeSkillSuggestions()
            skillScope = scope
            skillRead = Task { [weak self, weak surface] in
                guard let surface, let options = await surface.client.readSkillMentionOptions(addressedAgentIDs: scope),
                    !Task.isCancelled, let self, self.skillScope == scope else { return }
                self.skills = options
                self.query = nil
                self.update(in: surface)
            }
        }
        return skills
    }

    private func closeSkillSuggestions() {
        skillRead?.cancel()
        skillRead = nil
        skillScope = nil
        skills = nil
    }

    private func rebuildRows(query: ComposerMentionQuery, options: [MentionOption]?) {
        var rows: [ComposerMentionMenu.Row] = []
        let previous = selectedOption?.id
        optionRows = [:]
        let matches = options?.filter(query.matches) ?? []
        let groups: [(MentionOptionKind, String)]
        switch query.trigger {
        case .person: groups = [(.agent, "Captains"), (.user, "Humans")]
        case .project: groups = [(.chat, "Projects")]
        case .skill: groups = [(.skill, "Skills")]
        }
        for (kind, label) in groups {
            let group = matches.filter { $0.kind == kind }
            guard !group.isEmpty else { continue }
            rows.append(.heading(label))
            for option in group {
                optionRows[rows.count] = option
                let detail = kind == .agent ? "Captain in this chat" : option.description ?? option.sourceLabel
                rows.append(.option(ComposerMentionIdentity(id: option.id, name: option.label), detail))
            }
        }
        if rows.isEmpty { rows.append(.status(options == nil ? "Loading mentions…" : "No results")) }
        activeRow = optionRows.first(where: { $0.value.id == previous })?.key ?? optionRows.keys.min()
        menu.replace(rows, avatars: avatars) { [weak self] row in _ = self?.choose(row) }
    }

    private func choose(_ row: Int) -> Bool {
        guard let surface, isOpen, let query, let option = optionRows[row],
            surface.editingChat == surface.client.chatID, query == ComposerMentionQuery(in: surface.editor)
        else { return false }
        close()
        let editor = surface.editor
        let value = ComposerMentionText.insertion(option, replacing: query.range, in: editor, avatars: avatars)
        replace(value, in: query.range, editor: editor)
        return true
    }

    private func replace(_ value: NSAttributedString, in range: NSRange, editor: KitEditor, selection: NSRange? = nil) {
        guard let storage = editor.textStorage, range.location != NSNotFound, NSMaxRange(range) <= storage.length else { return }
        let previous = storage.attributedSubstring(from: range)
        let previousSelection = editor.selectedRange()
        let inserted = NSRange(location: range.location, length: value.length)
        let undo = editor.undoManager
        let replaying = undo?.isUndoing == true || undo?.isRedoing == true
        if !replaying { editor.breakUndoCoalescing() }
        replacing = true
        defer {
            replacing = false
            if let surface { update(in: surface) }
        }
        undo?.disableUndoRegistration()
        let permitted = editor.shouldChangeText(in: range, replacementString: value.string)
        if permitted {
            storage.replaceCharacters(in: range, with: value)
            editor.setSelectedRange(selection ?? NSRange(location: NSMaxRange(inserted), length: 0))
            ComposerMentionText.resetTypingAttributes(in: editor)
            editor.didChangeText()
            editor.scrollRangeToVisible(editor.selectedRange())
        }
        undo?.enableUndoRegistration()
        guard permitted else { return }
        undo?.registerUndo(withTarget: self) { [weak editor] mentions in
            guard let editor else { return }
            mentions.replace(previous, in: inserted, editor: editor, selection: previousSelection)
        }
        if !replaying { editor.breakUndoCoalescing() }
    }
}
