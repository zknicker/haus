import AppKit

/// Haus uses CSS superellipse(1.5), with circular arcs for fields, badges and message bubbles.
public enum KitCorners {
    public enum Join { case none, above, below }

    public static func path(_ box: CGRect, radius: CGFloat, round: Bool = false, join: Join = .none) -> NSBezierPath {
        let r = min(radius, box.width / 2, join == .none ? box.height / 2 : box.height)
        guard r > 0 else { return NSBezierPath(rect: box) }
        if round && join == .none { return NSBezierPath(roundedRect: box, xRadius: r, yRadius: r) }
        let path = NSBezierPath()
        // Blink fits two cubic segments per quadrant. These are the unit control points
        // at the Haus exponent 2^1.5. The midpoint is (1/2)^(1 / 2^1.5) on each axis.
        func corner(_ center: CGPoint, _ x: CGFloat, _ y: CGFloat) {
            func point(_ u: CGFloat, _ v: CGFloat) -> CGPoint {
                CGPoint(x: center.x + r * (u * x + v * y), y: center.y + r * (u * y - v * x))
            }
            path.line(to: point(0, 1))
            if round {
                path.curve(to: point(1, 0), controlPoint1: point(0.552285, 1), controlPoint2: point(1, 0.552285))
                return
            }
            path.curve(to: point(0.782654, 0.782654), controlPoint1: point(0.293043, 1),
                       controlPoint2: point(0.580455, 0.984853))
            path.curve(to: point(1, 0), controlPoint1: point(0.984853, 0.580455),
                       controlPoint2: point(1, 0.293043))
        }
        let left = box.minX + r, right = box.maxX - r
        let top = box.minY + r, bottom = box.maxY - r
        path.move(to: CGPoint(x: join == .above ? box.minX : left, y: box.minY))
        if join == .above { path.line(to: CGPoint(x: box.maxX, y: box.minY)) }
        else { corner(CGPoint(x: right, y: top), 1, 0) }
        if join == .below {
            path.line(to: CGPoint(x: box.maxX, y: box.maxY))
            path.line(to: CGPoint(x: box.minX, y: box.maxY))
        } else {
            corner(CGPoint(x: right, y: bottom), 0, 1)
            corner(CGPoint(x: left, y: bottom), -1, 0)
        }
        if join != .above { corner(CGPoint(x: left, y: top), 0, -1) }
        path.close()
        return path
    }

    @MainActor public static func clip(_ view: NSView, radius: CGFloat) {
        view.clipsToBounds = true
        guard let layer = view.layer, !layer.bounds.isEmpty else { return }
        let mask = layer.mask as? CAShapeLayer ?? CAShapeLayer()
        guard mask.frame != layer.bounds || layer.mask == nil else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        mask.frame = layer.bounds
        mask.path = path(mask.bounds, radius: radius).cgPath
        layer.mask = mask
        CATransaction.commit()
    }
}
