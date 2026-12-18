import AppKit

/// Daily processed tokens as one bar per UTC day, oldest on the left.
final class UsageBars: NSView {
    private(set) var values: [Int] = []

    override init(frame: NSRect) {
        super.init(frame: frame)
        setAccessibilityElement(true)
        setAccessibilityRole(.image)
        setAccessibilityLabel("Daily processed tokens")
    }

    required init?(coder: NSCoder) { nil }

    func show(_ values: [Int], days: Int) {
        guard values != self.values else { return }
        self.values = values
        let active = values.filter { $0 > 0 }.count
        let peak = values.max() ?? 0
        setAccessibilityValue(active == 0
            ? "No usage in the last \(days) days"
            : "\(active) of \(days) days with usage, peak \(peak.formatted(.number.notation(.compactName)))")
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        let baseline = NSBezierPath()
        baseline.move(to: CGPoint(x: 0, y: 0.5))
        baseline.line(to: CGPoint(x: bounds.width, y: 0.5))
        NSColor.separatorColor.setStroke()
        baseline.stroke()
        guard !values.isEmpty, let peak = values.max(), peak > 0 else { return }
        let slot = bounds.width / CGFloat(values.count)
        let gap = min(4, slot * 0.25)
        NSColor.controlAccentColor.setFill()
        for (index, value) in values.enumerated() where value > 0 {
            let height = max(2, (bounds.height - 4) * CGFloat(value) / CGFloat(peak))
            let bar = CGRect(x: CGFloat(index) * slot + gap / 2, y: 1, width: max(1, slot - gap), height: height)
            NSBezierPath(roundedRect: bar, xRadius: min(2, bar.width / 2), yRadius: min(2, bar.width / 2)).fill()
        }
    }
}
