import Foundation
import SwiftUI

/// The fills and inks a bubble transcript draws from a Captain's colour, mixed
/// in OKLab as desktop's `color-mix(in oklab, …)` mixes them
/// (`default-theme.css`, "Transcript turns").
enum TranscriptTint {
    /// A Captain's name above its bubbles: its colour pulled toward the ink.
    static func nameInk(_ tint: AgentTint?) -> HausTone {
        let base = swatch(tint)
        return HausTone(
            dark: base.readable(on: HausTone.canvas.dark, toward: HausTone.ink.dark),
            light: base.readable(on: HausTone.canvas.light, toward: HausTone.ink.light)
        )
    }

    /// The viewer's bubble: the place owner's colour at full strength, else the accent.
    static func selfFill(_ tint: AgentTint?) -> HausTone {
        HausTone(swatch(tint))
    }

    /// The scheme the viewer's bubble sets its words in: black on a light
    /// fill, white on anything darker, as desktop's ink threshold picks them.
    static func selfScheme(_ tint: AgentTint?) -> ColorScheme {
        swatch(tint).oklabLightness >= selfInkThreshold ? .light : .dark
    }

    /// Another person's bubble: a quiet wash of the owner's colour over the neutral fill.
    static func peerFill(_ tint: AgentTint?) -> HausTone {
        let base = swatch(tint)
        return HausTone(
            dark: base.mixed(with: HausDesignTokens.defaultFill.dark, by: HausDesignTokens.transcriptPeerTint),
            light: base.mixed(with: HausDesignTokens.defaultFill.light, by: HausDesignTokens.transcriptPeerTint)
        )
    }

    /// A Captain's bubble: the neutral fill in light, a soft lift of the ink
    /// off the canvas in dark.
    static let agentFill = HausTone(
        dark: HausTone.ink.dark.mixed(with: HausTone.canvas.dark, by: HausDesignTokens.transcriptAgentBubbleLift),
        light: HausDesignTokens.defaultFill.light
    )

    /// Code anywhere but the viewer's own bubble: a wash of the ink over
    /// whatever is behind it.
    static let codeFill = HausTone(
        dark: HausTone.ink.dark.faded(to: HausDesignTokens.inlineCodeTint),
        light: HausTone.ink.light.faded(to: HausDesignTokens.inlineCodeTint)
    )

    /// Code in the viewer's own bubble, desktop's `--bubble-code-fill`: a
    /// darker shade of the bubble, or a lighter one of a near-black bubble.
    static func selfCodeFill(_ tint: AgentTint?) -> HausTone {
        let fill = swatch(tint)
        let step = min(max((0.3 - fill.oklabLightness) * 1000, -0.065), 0.18)
        return HausTone(fill.lightened(by: step))
    }

    static let selfInkThreshold = 0.7

    private static func swatch(_ tint: AgentTint?) -> HausSwatch {
        tint?.tone.light ?? HausDesignTokens.accent.light
    }
}

extension HausSwatch {
    /// `fraction` of this swatch mixed into `other`, in OKLab.
    func mixed(with other: HausSwatch, by fraction: Double) -> HausSwatch {
        let a = OKLab(self)
        let b = OKLab(other)
        let mix = OKLab(
            l: a.l * fraction + b.l * (1 - fraction),
            a: a.a * fraction + b.a * (1 - fraction),
            b: a.b * fraction + b.b * (1 - fraction)
        )
        return mix.swatch(opacity: opacity * fraction + other.opacity * (1 - fraction))
    }

    /// This swatch at another OKLCH lightness, its chroma and hue kept.
    func lightened(by step: Double) -> HausSwatch {
        let lab = OKLab(self)
        return OKLab(l: lab.l + step, a: lab.a, b: lab.b).swatch(opacity: opacity)
    }

    func faded(to opacity: Double) -> HausSwatch {
        HausSwatch(rgb, opacity: opacity)
    }

    func contrast(with other: HausSwatch) -> Double {
        let a = luminance
        let b = other.luminance
        return (max(a, b) + 0.05) / (min(a, b) + 0.05)
    }

    private var luminance: Double {
        0.2126 * OKLab.linear(red) + 0.7152 * OKLab.linear(green) + 0.0722 * OKLab.linear(blue)
    }

    func readable(on canvas: HausSwatch, toward ink: HausSwatch) -> HausSwatch {
        var fraction = HausDesignTokens.transcriptNameInk
        while fraction > 0 {
            let result = mixed(with: ink, by: fraction)
            if result.contrast(with: canvas) >= 4.5 { return result }
            fraction -= 0.05
        }
        return ink
    }

    var oklabLightness: Double {
        OKLab(self).l
    }
}

private struct OKLab {
    let l: Double
    let a: Double
    let b: Double

    init(l: Double, a: Double, b: Double) {
        self.l = l
        self.a = a
        self.b = b
    }

    init(_ swatch: HausSwatch) {
        let r = Self.linear(swatch.red)
        let g = Self.linear(swatch.green)
        let bl = Self.linear(swatch.blue)
        let lc = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl)
        let mc = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl)
        let sc = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl)
        l = 0.2104542553 * lc + 0.7936177850 * mc - 0.0040720468 * sc
        a = 1.9779984951 * lc - 2.4285922050 * mc + 0.4505937099 * sc
        b = 0.0259040371 * lc + 0.7827717662 * mc - 0.8086757660 * sc
    }

    func swatch(opacity: Double) -> HausSwatch {
        let lc = pow(l + 0.3963377774 * a + 0.2158037573 * b, 3)
        let mc = pow(l - 0.1055613458 * a - 0.0638541728 * b, 3)
        let sc = pow(l - 0.0894841775 * a - 1.2914855480 * b, 3)
        let r = Self.channel(4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc)
        let g = Self.channel(-1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc)
        let bl = Self.channel(-0.0041960863 * lc - 0.7034186147 * mc + 1.7076147010 * sc)
        return HausSwatch(r << 16 | g << 8 | bl, opacity: opacity)
    }

    static func linear(_ value: Double) -> Double {
        value <= 0.04045 ? value / 12.92 : pow((value + 0.055) / 1.055, 2.4)
    }

    private static func channel(_ value: Double) -> UInt32 {
        let clamped = min(max(value, 0), 1)
        let encoded = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * pow(clamped, 1 / 2.4) - 0.055
        return UInt32((encoded * 255).rounded())
    }
}
