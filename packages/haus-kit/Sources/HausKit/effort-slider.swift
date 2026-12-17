import AppKit

/// Discrete effort choices with standard slider tracking, value and accessibility actions.
@MainActor public final class KitEffortSlider: NSView {
    public let slider = KitEffortControl()
    public var onChange: ((Int) -> Void)?
    private let levels: [String]
    private let caption = NSTextField(labelWithString: "Effort")
    private let output = NSTextField(labelWithString: "")
    private let lower = NSTextField(labelWithString: "Faster")
    private let upper = NSTextField(labelWithString: "Smarter")
    private let separator = NSBox()

    public init(levels: [String], selected: Int) {
        self.levels = levels
        super.init(frame: .init(x: 0, y: 0, width: 170, height: 72))
        separator.boxType = .separator
        upper.alignment = .right
        slider.minValue = 0
        slider.maxValue = Double(levels.count - 1)
        slider.numberOfTickMarks = levels.count
        slider.allowsTickMarkValuesOnly = true
        slider.integerValue = selected
        slider.controlSize = .small
        slider.setAccessibilityLabel("Effort")
        slider.target = self
        slider.action = #selector(changed)
        updateValue()
        for view in [separator, caption, output, lower, upper, slider] { addSubview(view) }
    }

    public required init?(coder: NSCoder) { nil }
    public override var isFlipped: Bool { true }

    public func style(_ palette: Palette) {
        slider.palette = palette
        for label in [caption, lower, upper, output] {
            label.font = palette.fonts[1]
            label.textColor = palette[label == output ? .text : .muted]
            label.sizeToFit()
        }
        needsLayout = true
    }

    public override func layout() {
        super.layout()
        separator.frame = .init(x: 0, y: 0, width: bounds.width, height: 1)
        caption.frame.origin = .init(x: 6, y: 10)
        output.frame.origin = .init(x: caption.frame.maxX + 2, y: 10)
        slider.frame = .init(x: 4, y: 29, width: bounds.width - 8, height: 22)
        lower.frame.origin = .init(x: 6, y: 52)
        upper.frame.origin = .init(x: bounds.width - upper.frame.width - 6, y: 52)
    }

    private func updateValue() {
        output.stringValue = levels[slider.integerValue]
        output.sizeToFit()
        slider.setAccessibilityValueDescription(output.stringValue)
    }

    @objc private func changed() {
        updateValue()
        onChange?(slider.integerValue)
    }
}

@MainActor public final class KitEffortControl: NSSlider {
    public var leave: (() -> Void)?
    public var search: (() -> Void)?
    fileprivate var palette: Palette? { didSet { needsDisplay = true } }

    public override func draw(_ dirtyRect: NSRect) {
        guard let palette else { return }
        let rail = CGRect(x: 2, y: bounds.midY - 6, width: bounds.width - 4, height: 12)
        let radius = KitMetrics.radius * 0.75
        let path = KitCorners.path(rail, radius: radius)
        palette[.raised].setFill()
        path.fill()
        let step = (rail.width - 10) / CGFloat(numberOfTickMarks - 1)
        let x = rail.minX + 5 + step * CGFloat(integerValue)
        NSGraphicsContext.saveGraphicsState()
        path.addClip()
        palette[.text].withAlphaComponent(0.22).setFill()
        NSRect(x: rail.minX, y: rail.minY, width: x - rail.minX, height: rail.height).fill()
        for index in 0..<numberOfTickMarks {
            NSRect(x: rail.minX + 4 + step * CGFloat(index), y: rail.midY - 2, width: 2, height: 4).fill()
        }
        NSGraphicsContext.restoreGraphicsState()
        palette[.text].setFill()
        let thumb = CGRect(x: x - 3.75, y: rail.midY - 4.5, width: 7.5, height: 9)
        KitCorners.path(thumb, radius: radius - KitMetrics.spacing / 2).fill()
    }

    public override func keyDown(with event: NSEvent) {
        guard event.modifierFlags.intersection([.command, .control, .option]).isEmpty else {
            return super.keyDown(with: event)
        }
        switch event.keyCode {
        case 53: leave?()
        case 48: search?()
        case 123, 125: step(-1)
        case 124, 126: step(1)
        case 115: step(-numberOfTickMarks)
        case 119: step(numberOfTickMarks)
        default: super.keyDown(with: event)
        }
    }

    @discardableResult private func step(_ by: Int) -> Bool {
        let next = max(0, min(numberOfTickMarks - 1, integerValue + by))
        guard next != integerValue else { return false }
        integerValue = next
        return sendAction(action, to: target)
    }

    public override func accessibilityPerformIncrement() -> Bool { step(1) }
    public override func accessibilityPerformDecrement() -> Bool { step(-1) }
}
