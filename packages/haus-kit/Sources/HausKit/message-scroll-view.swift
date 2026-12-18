import AppKit

/// AppKit owns wheel, gesture, momentum and elastic scrolling. Only an explicit
/// jump or a change to the followed end of the document drives the display link.
public final class KitMessageScrollView: NSScrollView {
    public enum Motion { case instant, arrival, jump }
    public var onViewportChange: (() -> Void)?
    public private(set) var isDriving = false
    private var link: CADisplayLink?
    private var flight: (distance: CGFloat, start: CFTimeInterval, motion: Motion)?
    // Gallery can drive the same animation with a fixed clock in an unshown window.
    var manualTime: CFTimeInterval?
    public var isFollowing: Bool { flight != nil }
    private var end: CGFloat { max(0, (documentView?.bounds.height ?? 0) - contentView.bounds.height) }
    // Same edge tolerance as the Haus message scroller and saved chat positions.
    public var followsEnd: Bool { isFollowing || end - contentView.bounds.minY <= 8 }

    public init() {
        super.init(frame: .zero)
        drawsBackground = false
        borderType = .noBorder
        hasVerticalScroller = true
        scrollerStyle = .overlay
        autohidesScrollers = true
        contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(self, selector: #selector(moved),
            name: NSView.boundsDidChangeNotification, object: contentView)
    }

    required init?(coder: NSCoder) { nil }

    public override func reflectScrolledClipView(_ clip: NSClipView) {
        super.reflectScrolledClipView(clip)
        // The reader is still at the end while the new row slides into place.
        // Keep AppKit's sizing and visibility, and let explicit jumps track the real offset.
        if flight?.motion == .arrival { verticalScroller?.doubleValue = 1 }
    }

    public override func scrollWheel(with event: NSEvent) {
        if event.scrollingDeltaY != 0 || event.phase == .began { cancelFollow() }
        super.scrollWheel(with: event)
    }

    public override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window == nil { stopFlight() }
    }

    @objc private func moved() {
        if !isDriving { stopFlight() }
        onViewportChange?()
    }

    public func cancelFollow() {
        guard isFollowing else { return }
        stopFlight()
        onViewportChange?()
    }

    private func stopFlight() {
        guard let flight else { return }
        link?.invalidate()
        link = nil
        self.flight = nil
        if flight.motion == .arrival { reflectScrolledClipView(contentView) }
    }

    public func restoreTop(_ y: CGFloat) {
        stopFlight()
        move(to: y)
    }

    /// A collapsing composer changes the viewport while the sent bubble is still arriving.
    public func fitViewport(_ frame: CGRect, following: Bool) {
        let top = contentView.bounds.minY
        let gap = isFollowing ? end - top : 0
        isDriving = true
        self.frame = frame
        isDriving = false
        if following { move(to: end - gap) }
        else { restoreTop(top) }
    }

    public func followEnd(_ motion: Motion) {
        let canAnimate = window?.isVisible == true && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        guard motion != .instant, manualTime != nil || canAnimate,
              end - contentView.bounds.minY > 1 else { return restoreTop(end) }
        stopFlight()
        flight = (end - contentView.bounds.minY, manualTime ?? CACurrentMediaTime(), motion)
        reflectScrolledClipView(contentView)
        guard manualTime == nil else { return }
        let display = displayLink(target: self, selector: #selector(step))
        link = display
        let rate = Float(window?.screen?.maximumFramesPerSecond ?? 60)
        display.preferredFrameRateRange = CAFrameRateRange(minimum: min(30, rate), maximum: rate, preferred: rate)
        display.add(to: .main, forMode: .common)
    }

    @objc private func step(_ display: CADisplayLink) {
        guard display === link else { return }
        advanceFollow(to: display.targetTimestamp)
    }

    func advanceFollow(to time: CFTimeInterval) {
        guard let flight else { return }
        let remaining = max(0, 1 - (time - flight.start) / 0.18)
        if remaining == 0 { return restoreTop(end) }
        move(to: end - flight.distance * remaining * remaining * remaining)
    }

    private func move(to y: CGFloat) {
        let top = min(end, max(0, y))
        guard contentView.bounds.minY != top else { return }
        isDriving = true
        defer { isDriving = false }
        contentView.scroll(to: CGPoint(x: 0, y: top))
        reflectScrolledClipView(contentView)
    }
}
