import AppKit
import HausKit

/// Copy code. This borderless native button keeps input, focus and accessibility;
/// Kit's shared Copy face draws the glyph and the Copied feedback, which resets
/// two seconds after the last press and settles at once under Reduce Motion.
final class CopyCodeButton: NSButton {
    let code: String
    let face: KitCopyButton
    private let clipboard: () -> NSPasteboard?

    init(_ code: String, face: KitCopyButton, clipboard: @escaping () -> NSPasteboard?) {
        self.code = code
        self.face = face
        self.clipboard = clipboard
        super.init(frame: .zero)
        title = ""
        imagePosition = .noImage
        isBordered = false
        target = self
        action = #selector(copyCode)
        setAccessibilityLabel("Copy code")
        syncTooltip()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    func connect(_ surface: Surface?, palette: Palette) {
        face.place(in: self, at: bounds, palette: palette)
        face.motionAllowed = { [weak surface] in surface?.motionAllowed == true }
        face.changed = { [weak self, weak surface] in
            self?.syncTooltip()
            surface?.updateMotion()
        }
        syncTooltip()
    }

    override func setFrameSize(_ size: NSSize) {
        super.setFrameSize(size)
        if face.superview === self { face.frame = bounds }
    }

    @objc private func copyCode() {
        guard let clipboard = clipboard() else { return }
        face.copyText(code, to: clipboard, success: "Code copied")
    }

    private func syncTooltip() {
        toolTip = face.copied ? "Copied" : "Copy code"
    }
}

extension Surface {
    func advanceCopies(by delta: CGFloat) {
        actions.copyButton.advance(by: delta)
        transcript.advanceCodeCopies(by: delta)
    }
}
