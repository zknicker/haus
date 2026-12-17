import AppKit

@MainActor enum KitOverlayMotion {
    static func enter(
        _ view: NSView, from anchor: CGPoint, scale: CGFloat, verticalOffset: CGFloat, animated: Bool
    ) {
        guard animated, view.window?.isVisible == true else { return }
        view.wantsLayer = true
        guard let layer = view.layer else { return }
        let start = transform(view, scale: scale, around: anchor, offset: verticalOffset)
        play(layer, from: 0, to: 1, from: start, to: CATransform3DIdentity, duration: 0.15)
    }

    static func exit(_ view: NSView, toward anchor: CGPoint, animated: Bool) {
        guard animated, view.window?.isVisible == true, let layer = view.layer else {
            view.removeFromSuperview()
            return
        }
        let current = layer.presentation() ?? layer
        let opacity = current.opacity
        let start = current.transform
        let target = transform(view, scale: 0.95, around: anchor, offset: 0)
        CATransaction.begin()
        CATransaction.setCompletionBlock { [weak view] in
            MainActor.assumeIsolated { view?.removeFromSuperview() }
        }
        layer.opacity = 0
        play(layer, from: opacity, to: 0, from: start, to: target, duration: 0.10)
        CATransaction.commit()
    }

    private static func transform(_ view: NSView, scale: CGFloat, around anchor: CGPoint, offset: CGFloat)
        -> CATransform3D
    {
        let x = (anchor.x - view.bounds.midX) * (1 - scale)
        let y = (anchor.y - view.bounds.midY) * (1 - scale) + offset
        return CATransform3DScale(CATransform3DMakeTranslation(x, y, 0), scale, scale, 1)
    }

    private static func play(
        _ layer: CALayer, from opacity: Float, to newOpacity: Float,
        from transform: CATransform3D, to newTransform: CATransform3D, duration: TimeInterval
    ) {
        let fade = CABasicAnimation(keyPath: "opacity")
        fade.fromValue = opacity
        fade.toValue = newOpacity
        fade.duration = duration
        let move = CABasicAnimation(keyPath: "transform")
        move.fromValue = NSValue(caTransform3D: transform)
        move.toValue = NSValue(caTransform3D: newTransform)
        move.duration = duration
        let group = CAAnimationGroup()
        group.animations = [fade, move]
        group.duration = duration
        group.timingFunction = CAMediaTimingFunction(controlPoints: 0.25, 0.1, 0.25, 1)
        layer.add(group, forKey: "overlayMotion")
    }
}
