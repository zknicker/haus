import Metal

#if SWIFT_PACKAGE
    import Display
#endif

// Both endpoints rasterize once. The moving edge reveals rows at their original scale.
struct Disclosure {
    let previous: MTLTexture
    let region: CGRect
    let following: Float
    let start: Float
    let end: Float
    var elapsed: Float = 0
    static let duration: Float = 0.22

    var fraction: Float {
        let remaining = max(0, 1 - elapsed / Self.duration)
        return end + (start - end) * remaining * remaining
    }

    var area: CGRect {
        CGRect(x: region.minX, y: region.minY, width: region.width, height: region.height + CGFloat(following))
    }

    // Mirror the Metal clip and translation for pointer input and focus rings.
    func projected(_ bounds: CGRect) -> CGRect {
        guard area.contains(CGPoint(x: bounds.midX, y: bounds.midY)) else { return bounds }
        let visible = region.height * CGFloat(fraction)
        if end == 1 && bounds.minY < region.maxY {
            var mask = region
            mask.size.height = visible
            return bounds.intersection(mask)
        }
        return bounds.offsetBy(dx: 0, dy: visible - region.height * CGFloat(end))
    }

    var cover: Quad {
        let top = Float(region.minY)
        let height = Float(region.height)
        return Quad(
            rect: [Float(region.minX), top, Float(region.width), height + following],
            params: [-2, height * fraction, end, following])
    }
}

extension Renderer {
    public func finishDisclosure() { disclosure = nil }
    public var revealing: Bool { disclosure != nil }
    public var disclosureHeight: Float? {
        guard let disclosure else { return nil }
        return Float(disclosure.region.height) * disclosure.fraction
    }

    public func hit(_ point: CGPoint, in scene: any DisplayScene) -> Command? {
        guard let disclosure, disclosure.area.contains(point) else { return scene.hit(point) }
        return scene.controls.last { disclosure.projected($0.bounds).contains(point) }
    }

    public func toggle(_ item: Command, in scene: any DisplayScene, reduceMotion: Bool) {
        guard item.semanticRole == .disclosure, !reduceMotion, let page,
            let body = scene.items.first(where: {
                $0.type == .disclosureBody && $0.option == item.option && $0.value == item.value
            })
        else {
            disclosure = nil
            return
        }
        let start = disclosure?.region == body.bounds ? disclosure!.fraction : Float(item.selected)
        disclosure = Disclosure(
            previous: page, region: body.bounds, following: body.radius, start: start,
            end: item.selected == 0 ? 1 : 0)
    }

    public func advanceDisclosure(by seconds: Float) {
        guard var next = disclosure else { return }
        next.elapsed += seconds
        disclosure = next.elapsed < Disclosure.duration ? next : nil
    }
}
