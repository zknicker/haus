import AppKit

struct StickerTween {
    var from: CGFloat = 0
    var to: CGFloat = 0
    var duration: CGFloat = 0
    var spring = false
    var time: CGFloat = 0
    var active: Bool { time < duration }
    var value: CGFloat {
        guard active else { return to }
        let t = time / duration
        let u = spring ? ease(t, 0.3, 1.5, 0.5, 1) : ease(t)
        return from + (to - from) * u
    }

    static let stampDuration: CGFloat = 0.65

    static func stamp(in ctx: CGContext, age: CGFloat) -> CGFloat {
        let t = age / stampDuration
        if t < 0.1 {
            let k = ease(t / 0.1)
            ctx.scaleBy(x: 8 - 0.98*k, y: 8 - 0.98*k)
            ctx.rotate(by: (-18 + 4*k) * .pi / 180)
            return k
        } else if t < 0.44 {
            let k = 1 - ease((t - 0.1)/0.34, 0.55, 0, 1, 0.45)
            ctx.scaleBy(x: 1 + 6.02*k, y: 1 + 6.02*k)
            ctx.rotate(by: -14*k * .pi / 180)
        } else if t < 0.52 {
            let k = ease((t - 0.44)/0.08)
            ctx.scaleBy(x: 1 + 0.22*k, y: 1 - 0.24*k)
        } else if t < 0.70 {
            let k = ease((t - 0.52)/0.18, 0.25, 0.1, 0.25, 1)
            ctx.scaleBy(x: 1.22 - 0.28*k, y: 0.76 + 0.31*k)
        } else if t < 1 {
            let k = 1 - ease((t - 0.70)/0.30, 0.25, 0.1, 0.25, 1)
            ctx.scaleBy(x: 1 - 0.06*k, y: 1 + 0.07*k)
        }
        return 1
    }
}

// CSS timing curves map elapsed time to x, not to the Bezier parameter.
private func ease(_ time: CGFloat, _ x1: CGFloat = 0, _ y1: CGFloat = 0,
                  _ x2: CGFloat = 0.58, _ y2: CGFloat = 1) -> CGFloat {
    if time <= 0 || time >= 1 { return min(1, max(0, time)) }
    func curve(_ t: CGFloat, _ a: CGFloat, _ b: CGFloat) -> CGFloat {
        let u = 1 - t
        return t * (3*u*(u*a + t*b) + t*t)
    }
    var low: CGFloat = 0, high: CGFloat = 1
    for _ in 0..<14 {
        let mid = (low + high) / 2
        if curve(mid, x1, x2) < time { low = mid } else { high = mid }
    }
    return curve((low + high) / 2, y1, y2)
}

struct StickerBurst {
    private struct Particle {
        let delay, x, y, size: CGFloat
        let puff: Bool
    }
    private var particles: [Particle] = []
    private let puffColor, speckColor: CGColor

    @MainActor init(key: String, palette: Palette) {
        puffColor = palette[.reaction_puff].cgColor
        speckColor = palette[.reaction_speck].cgColor
        // Same stable hash and Mulberry32 sequence as sticker-burst.tsx.
        var seed = key.utf16.reduce(UInt32(0x811c9dc5)) { ($0 ^ UInt32($1)) &* 0x01000193 }
        func random() -> CGFloat {
            seed &+= 0x6d2b79f5
            var n = (seed ^ (seed >> 15)) &* (seed | 1)
            n ^= n &+ ((n ^ (n >> 7)) &* (n | 61))
            return CGFloat(n ^ (n >> 14)) / 4294967296
        }
        let spread: CGFloat = 20.0 / 26
        for i in 0..<18 {
            let r = (22 + random()*48) * spread
            let angle = -0.55 + random()*0.9
            particles.append(Particle(delay: random()*0.08, x: (cos(angle)*r).rounded() * (i%2 == 0 ? 1 : -1),
                y: (sin(angle)*r*0.6).rounded(), size: (floor(9 + random()*16)*spread).rounded(), puff: true))
        }
        for i in 0..<14 {
            let angle = i < 9 ? CGFloat.pi*(1.05 + random()*0.9)
                : (random() < 0.5 ? -0.3 : .pi - 0.2) + random()*0.5
            let r = (50 + random()*45) * spread
            particles.append(Particle(delay: random()*0.05, x: (cos(angle)*r).rounded(),
                y: (sin(angle)*r*0.8).rounded(), size: max(2, (floor(3 + random()*4)*spread).rounded()), puff: false))
        }
    }

    func impact(at age: CGFloat) -> CGFloat {
        let t = ease((age - 0.29)/0.25)
        if t < 0.3 { return 2*t/0.3 }
        if t < 0.6 { return 2 - (t-0.3)*10 }
        return (t-1)/0.4
    }

    func draw(in ctx: CGContext, age: CGFloat) {
        let t = age - 0.29
        guard t > 0 else { return }
        ctx.saveGState()
        defer { ctx.restoreGState() }
        if t < 0.45 {
            let k = t/0.45
            let r = 0.5 + 1.8*ease(k)
            ctx.setAlpha(0.7 * (k < 0.06 ? ease(k/0.06) : 1 - ease((k-0.06)/0.94)))
            ctx.setLineWidth(1.5*r)
            ctx.setStrokeColor(speckColor)
            ctx.strokeEllipse(in: CGRect(x: -12.25*r, y: 2.88 - 4.75*r, width: 24.5*r, height: 9.5*r))
        }
        for p in particles {
            let k = (t - p.delay) / (p.puff ? 0.85 : 0.6)
            guard k > 0 && k < 1 else { continue }
            let peak: CGFloat = p.puff ? 0.12 : 0.08
            func progress(_ s: CGFloat) -> CGFloat {
                p.puff ? ease(s, 0.12, 0.8, 0.3, 1) : ease(s, 0.1, 0.9, 0.3, 1)
            }
            let u = progress(k)
            let d = p.size * (p.puff ? 0.2 + 0.8*u : 1 - 0.7*u)
            ctx.setAlpha(k < peak ? progress(k/peak) : 1 - progress((k-peak)/(1-peak)))
            ctx.setFillColor(p.puff ? puffColor : speckColor)
            ctx.fillEllipse(in: CGRect(x: p.x*u-d/2, y: 4.8 + (p.y - (p.puff ? 8 : 0))*u-d/2, width: d, height: d))
        }
    }
}
