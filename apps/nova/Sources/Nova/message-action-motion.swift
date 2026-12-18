import AppKit
import HausKit
import QuartzCore

/// Pointer feedback and motion for message actions. The hover bar appears and leaves at once, like
/// the Electron turn island. Modal menus fade in like its popover. Every exit is immediate, so no
/// invisible target outlives what the person sees.
extension MessageActions {
    func drawFeedback() {
        let colors = Palette(self)
        for case let button as MessageActionButton in buttons where controls.indices.contains(button.tag) {
            let id = button.identifier?.rawValue
            let down = button.isHighlighted
            let over = id != nil && hover == id && (pressed == nil || down)
            guard down || over || button.showsRing else { continue }
            let control = controls[button.tag]
            let path = KitCorners.path(button.frame, radius: CGFloat(control.radius), round: control.curve == 1)
            if down || over {
                colors[.text].withAlphaComponent(down ? 0.12 : 0.08).setFill()
                path.fill()
            }
            if button.showsRing {
                colors[.focus].setStroke()
                path.lineWidth = 2
                path.stroke()
            }
        }
    }

    /// The bar, plus the gap between it and its message, so crossing to the bar never drops it or
    /// hands it to the neighbouring message.
    func hoverHold(_ origin: CGRect) -> [CGRect] {
        let cards = items.filter { $0.type == .card }.map(\.bounds)
        guard let card = cards.first.map({ cards.reduce($0) { $0.union($1) } }) else { return [] }
        var hold = [card.insetBy(dx: -3, dy: -6)]
        let left = min(card.minX, origin.minX)
        let width = max(card.maxX, origin.maxX) - left
        if card.maxY < origin.minY {
            hold.append(CGRect(x: left, y: card.maxY, width: width, height: origin.minY - card.maxY + 2))
        } else if card.minY > origin.maxY {
            hold.append(CGRect(x: left, y: origin.maxY - 2, width: width, height: card.minY - origin.maxY + 2))
        }
        return hold
    }

    /// Leaving a hover target keeps the bar only while the pointer is over its message or crossing
    /// to the bar. Keyboard focus in the bar keeps it until the person moves focus away.
    func pointerLeft(at location: CGPoint) {
        guard !isHidden, !modal, !ownsFocus, !isOverToolbar(location),
            let surface = superview as? Surface else { return }
        let view = surface.transcript.view
        let point = view.convert(location, from: nil)
        if !view.visibleRect.contains(point) || surface.transcript.row(at: point)?.message.id != messageID {
            close()
        }
    }

    func animateEntry() {
        guard modal, window?.isVisible == true, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        wantsLayer = true
        let fade = CABasicAnimation(keyPath: "opacity")
        fade.fromValue = 0
        fade.duration = 0.12
        fade.timingFunction = CAMediaTimingFunction(name: .easeOut)
        layer?.add(fade, forKey: "entry")
    }

    func cancelEntry() { layer?.removeAnimation(forKey: "entry") }
}
