import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// One reading of how far the keyboard reaches up from the bottom of the screen, and whether the
/// keyboard is on its way somewhere: rising, falling, or under a finger. A moving keyboard is read
/// every frame, so the layout that follows it takes each reading as it comes, with no animation.
struct KeyboardInsetSample: Equatable {
    /// Distance from the screen's bottom edge to the keyboard's top edge — the home-indicator
    /// inset when no keyboard is up, never less.
    let inset: CGFloat
    let isMoving: Bool

    /// The inset a keyboard whose top edge sits at `keyboardTop` implies, both measured in the same
    /// space as `screenBottom`. A keyboard below the screen — hidden — reads as the safe area, and
    /// so does any keyboard frame while nothing is editing: after a cancelled back swipe out of a
    static func inset(
        screenBottom: CGFloat,
        keyboardTop: CGFloat,
        bottomSafeArea: CGFloat,
        isEditing: Bool
    ) -> CGFloat {
        guard isEditing else { return bottomSafeArea }
        return max(bottomSafeArea, (screenBottom - keyboardTop).rounded(.toNearestOrAwayFromZero))
    }

    /// The part of the window's bottom safe area a view reaches into. A
    /// screen that ends at the fold above another pane reaches none of it,
    /// and a keyboard below that edge reaches nothing either.
    static func bottomSafeArea(windowInset: CGFloat, windowBottom: CGFloat, viewBottom: CGFloat) -> CGFloat {
        max(windowInset - (windowBottom - viewBottom), 0)
    }
}

#if canImport(UIKit)

extension View {
    /// Reports the keyboard's reach from the screen bottom, frame by frame while it moves. Attach to a view that spans the screen; the reader ignores safe areas itself.
    func onKeyboardInsetChange(_ action: @escaping (KeyboardInsetSample) -> Void) -> some View {
        background {
            KeyboardInsetReader(onChange: action)
                .ignoresSafeArea()
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }
}

/// Reads the keyboard from UIKit's keyboard layout guide rather than from SwiftUI's keyboard safe
/// area. The guide is what follows a finger through an interactive dismissal, it is correct
/// whenever the view is in a window — a safe area read through a `GeometryReader` went stale
/// across a navigation pop and left the composer under a returning keyboard — and it is
/// independent of the shell's layout, so the sidebar never resizes for a keyboard.
private struct KeyboardInsetReader: UIViewRepresentable {
    let onChange: (KeyboardInsetSample) -> Void

    func makeUIView(context: Context) -> KeyboardInsetView {
        let view = KeyboardInsetView()
        view.onChange = onChange
        return view
    }

    func updateUIView(_ view: KeyboardInsetView, context: Context) {
        view.onChange = onChange
    }
}

private final class KeyboardInsetView: UIView {
    var onChange: ((KeyboardInsetSample) -> Void)?
    private let probe = KeyboardGuideProbe()
    private var reported: KeyboardInsetSample?
    private var guideTracking = KeyboardGuideTracking()
    /// Rides the keyboard's announced animation; its presentation is where the keyboard is now.
    private let follower = UIView()
    private var travel: (id: Int, inset: CGFloat, size: CGSize)?
    private var travelCount = 0
    private var link: TranscriptSettleLink?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        probe.onMove = { [weak self] in self?.setNeedsLayout() }
        follower.isUserInteractionEnabled = false
        addSubview(follower)
        KeyboardAnnouncement.shared.listen()
        // Selector-based, so the registration ends with the view.
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(keyboardWillChangeFrame(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification,
            object: nil
        )
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    /// The announced frame is travelled to on the keyboard's own duration and curve. An
    /// announcement made while this screen is off the window is picked up when it returns
    /// (`didMoveToWindow`).
    @objc private func keyboardWillChangeFrame(_ note: Notification) {
        let duration = (note.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0
        let curve = (note.userInfo?[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt) ?? 0
        guideTracking.announce()
        guard let window,
              let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect
        else { return }
        let screen = (note.object as? UIScreen) ?? window.screen
        KeyboardAnnouncement.shared.frame = KeyboardAnnouncedFrame(frame: end, screenBounds: screen.bounds)
        let inset = KeyboardInsetSample.inset(
            screenBottom: bounds.maxY,
            keyboardTop: screen.coordinateSpace.convert(end, to: self).minY,
            bottomSafeArea: KeyboardInsetSample.bottomSafeArea(of: window, below: convert(bounds, to: window).maxY),
            isEditing: KeyboardResponderProbe.current() != nil
        )
        move(to: inset, duration: duration, options: UIView.AnimationOptions(rawValue: curve << 16))
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard let window else {
            endTravel()
            probe.removeFromSuperview()
            return
        }
        probe.mount(under: window, for: self)
        setNeedsLayout()
    }

    /// Animates `follower` exactly as UIKit animates the keyboard and reports where it stands each
    /// frame. A SwiftUI animation started from the notification leaves a few frames after the
    /// keyboard does, long enough for the keyboard to cover the composer.
    private func move(to inset: CGFloat, duration: TimeInterval, options: UIView.AnimationOptions) {
        guard travel?.inset != inset else { return }
        guard let standing = reported?.inset, standing != inset, duration > 0 else {
            endTravel()
            report(inset, isMoving: false)
            return
        }
        if travel == nil {
            UIView.performWithoutAnimation { follower.frame = followerFrame(inset: standing) }
        }
        travelCount += 1
        let id = travelCount
        travel = (id, inset, bounds.size)
        UIView.animate(withDuration: duration, delay: 0, options: [options, .beginFromCurrentState]) {
            self.follower.frame = self.followerFrame(inset: inset)
        } completion: { [weak self] _ in
            guard let self, self.travel?.id == id else { return }
            self.endTravel()
            self.report(inset, isMoving: false)
        }
        guard link == nil else { return }
        link = TranscriptSettleLink { [weak self] _ in
            guard let self, self.travel != nil else { return false }
            if let standing = self.follower.layer.presentation()?.frame.minY {
                self.report(self.bounds.maxY - standing, isMoving: true)
            }
            return true
        }
    }

    private func followerFrame(inset: CGFloat) -> CGRect {
        CGRect(x: 0, y: bounds.maxY - inset, width: 1, height: 1)
    }

    private func endTravel() {
        travel = nil
        link?.invalidate()
        link = nil
        follower.layer.removeAllAnimations()
    }

    /// The outermost view's guide follows a finger through an interactive dismissal. This view's
    /// own does not on the Duo's inner display: every guide inside a split reads as no keyboard.
    /// A guide can still read so under a screen mounted while the keyboard is up. The announced
    /// frame settles
    /// both (`KeyboardGuideTracking`). A frame announced on another screen, before a rotation or
    /// a fold, settles nothing.
    override func layoutSubviews() {
        super.layoutSubviews()
        guard let window, let guide = probe.keyboardFrame(in: self) else { return }
        if let travel {
            guard travel.size != bounds.size else { return }
            endTravel()
        }
        let screen = window.screen
        let announced = KeyboardAnnouncement.shared.frame?.frame(onScreen: screen.bounds)
        let keyboardTop = guideTracking.keyboardTop(
            guide: guide.minY,
            announced: announced.map { screen.coordinateSpace.convert($0, to: self).minY },
            hidden: bounds.maxY - safeAreaInsets.bottom
        )
        let inset = KeyboardInsetSample.inset(
            screenBottom: bounds.maxY,
            keyboardTop: keyboardTop,
            bottomSafeArea: KeyboardInsetSample.bottomSafeArea(of: window, below: convert(bounds, to: window).maxY),
            isEditing: KeyboardResponderProbe.current() != nil
        )
        report(inset, isMoving: guideTracking.followsDrag)
    }

    private func report(_ inset: CGFloat, isMoving: Bool) {
        let sample = KeyboardInsetSample(inset: inset, isMoving: isMoving)
        guard sample != reported else { return }
        reported = sample
        onChange?(sample)
    }
}

/// Stands on the keyboard guide of the outermost view under the window, and says when it moves.
private final class KeyboardGuideProbe: UIView {
    var onMove: (() -> Void)?

    func mount(under window: UIWindow, for reader: UIView) {
        var root = reader
        while let parent = root.superview, parent !== window { root = parent }
        isUserInteractionEnabled = false
        translatesAutoresizingMaskIntoConstraints = false
        root.addSubview(self)
        NSLayoutConstraint.activate([
            leadingAnchor.constraint(equalTo: root.leadingAnchor),
            widthAnchor.constraint(equalToConstant: 1),
            topAnchor.constraint(equalTo: root.keyboardLayoutGuide.topAnchor),
            bottomAnchor.constraint(equalTo: root.bottomAnchor),
        ])
    }

    func keyboardFrame(in reader: UIView) -> CGRect? {
        superview.map { reader.convert($0.keyboardLayoutGuide.layoutFrame, from: $0) }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        onMove?()
    }
}

extension KeyboardInsetSample {
    @MainActor
    static func bottomSafeArea(of window: UIWindow, below viewBottom: CGFloat) -> CGFloat {
        bottomSafeArea(windowInset: window.safeAreaInsets.bottom, windowBottom: window.bounds.maxY, viewBottom: viewBottom)
    }
}

/// The keyboard frame the last keyboard notification announced, kept for every reader so one
/// mounted under a keyboard already up still knows where it is.
@MainActor
private final class KeyboardAnnouncement {
    static let shared = KeyboardAnnouncement()
    var frame: KeyboardAnnouncedFrame?
    private var observer: NSObjectProtocol?

    func listen() {
        guard observer == nil else { return }
        observer = NotificationCenter.default.addObserver(
            forName: UIResponder.keyboardWillChangeFrameNotification,
            object: nil,
            queue: .main
        ) { note in
            guard let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect,
                  let screen = note.object as? UIScreen
            else { return }
            MainActor.assumeIsolated {
                KeyboardAnnouncement.shared.frame = KeyboardAnnouncedFrame(frame: end, screenBounds: screen.bounds)
            }
        }
    }
}

/// Whether anything is editing — the one condition under which a keyboard frame belongs to a screen.
@MainActor
private enum KeyboardResponderProbe {
    private static weak var found: UIResponder?

    static func current() -> UIResponder? {
        found = nil
        UIApplication.shared.sendAction(#selector(UIResponder.hausReportFirstResponder), to: nil, from: nil, for: nil)
        return found
    }

    static func record(_ responder: UIResponder) { found = responder }
}

extension UIResponder {
    @objc fileprivate func hausReportFirstResponder() { KeyboardResponderProbe.record(self) }
}

#else

extension View {
    func onKeyboardInsetChange(_ action: @escaping (KeyboardInsetSample) -> Void) -> some View { self }
}

#endif
