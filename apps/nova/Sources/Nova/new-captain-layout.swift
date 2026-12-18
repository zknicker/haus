import AppKit
import HausKit

extension NewCaptainPanel {
    static let width: CGFloat = 440

    func build() {
        card.boxType = .custom
        card.fillColor = .windowBackgroundColor
        card.borderColor = .separatorColor
        card.borderWidth = 1
        card.cornerRadius = 12
        card.titlePosition = .noTitle
        card.contentViewMargins = NSSize(width: 20, height: 20)
        card.translatesAutoresizingMaskIntoConstraints = false
        addSubview(card)

        let title = NSTextField(labelWithString: "New Captain")
        title.font = .systemFont(ofSize: NSFont.systemFontSize + 4, weight: .semibold)
        title.setAccessibilityRole(.staticText)

        nameField.placeholderString = "Name"
        nameField.setAccessibilityLabel("Name")
        aboutField.placeholderString = "Optional"
        aboutField.setAccessibilityLabel("Description")
        handleLabel.textColor = .secondaryLabelColor
        handleLabel.setAccessibilityLabel("Handle")
        for field in [nameField, aboutField] {
            field.delegate = self
            field.lineBreakMode = .byTruncatingTail
            field.usesSingleLineMode = true
            field.cell?.isScrollable = true
        }
        for (popup, label) in zip(popups, ["Project", "Machine", "Model", "Reasoning"]) {
            popup.autoenablesItems = false
            popup.target = self
            popup.action = #selector(picked(_:))
            popup.setAccessibilityLabel(label)
            popup.cell?.setAccessibilityLabel(label)
        }
        notice.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        notice.setAccessibilityLabel("Status")

        let rows: [(String, NSView)] = [
            ("Name", nameField), ("", handleLabel), ("Description", aboutField), ("Project", project),
            ("Machine", machine), ("Model", model), ("Reasoning", effort),
        ]
        let grid = NSGridView(views: rows.map { label, control in
            let caption = NSTextField(labelWithString: label)
            caption.alignment = .right
            caption.setAccessibilityElement(false)
            return [caption, control]
        })
        grid.rowSpacing = 10
        grid.columnSpacing = 12
        grid.column(at: 0).xPlacement = .trailing
        grid.column(at: 1).width = 280
        grid.rowAlignment = .firstBaseline
        for row in 0..<grid.numberOfRows { grid.row(at: row).cell(at: 1).xPlacement = .fill }

        cancel.target = self
        cancel.action = #selector(cancelForm)
        cancel.keyEquivalent = "\u{1b}"
        cancel.bezelStyle = .push
        create.target = self
        create.action = #selector(submit)
        create.keyEquivalent = "\r"
        create.bezelStyle = .push
        let buttons = NSStackView(views: [NSView(), cancel, create])
        buttons.orientation = .horizontal
        buttons.spacing = 8
        buttons.setHuggingPriority(.defaultLow, for: .horizontal)

        let stack = NSStackView(views: [title, grid, notice, buttons])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        card.contentView?.addSubview(stack)
        guard let content = card.contentView else { return }
        NSLayoutConstraint.activate([
            card.centerXAnchor.constraint(equalTo: centerXAnchor),
            card.centerYAnchor.constraint(equalTo: centerYAnchor),
            card.widthAnchor.constraint(equalToConstant: Self.width),
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            stack.topAnchor.constraint(equalTo: content.topAnchor),
            stack.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            buttons.widthAnchor.constraint(equalTo: stack.widthAnchor),
            notice.widthAnchor.constraint(equalTo: stack.widthAnchor),
        ])

    }

    @objc func cancelForm() { close() }
}
