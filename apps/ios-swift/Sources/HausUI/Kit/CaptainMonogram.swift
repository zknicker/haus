import SwiftUI

/// A Captain's monogram tint, stable for its id across launches.
enum CaptainTint {
    static let palette: [HausTone] = [
        HausTone(HausSwatch(0x3F8CF5)),
        HausTone(HausSwatch(0xF59A52)),
        HausTone(HausSwatch(0x4CC38A)),
        HausTone(HausSwatch(0x9A80F0)),
        HausTone(HausSwatch(0xE5675F)),
        HausTone(HausSwatch(0x3CB8C9)),
    ]

    /// FNV-1a over the id's bytes: `hashValue` is reseeded every launch.
    static func index(for id: String) -> Int {
        let hash = id.utf8.reduce(UInt32(2_166_136_261)) { ($0 ^ UInt32($1)) &* 16_777_619 }
        return Int(hash % UInt32(palette.count))
    }

    static func color(for id: String) -> Color {
        palette[index(for: id)].color
    }
}

/// A Captain's initial in white on a top-to-bottom gradient of its tint.
struct CaptainMonogram: View {
    let initial: String
    let tint: Color
    let fontSize: CGFloat

    var body: some View {
        LinearGradient(
            colors: [tint, tint.mix(with: .black, by: 0.25)],
            startPoint: UnitPoint(x: 0.33, y: 0),
            endPoint: UnitPoint(x: 0.67, y: 1)
        )
        .overlay {
            Text(initial)
                .font(HausFont.font(size: fontSize, weight: .semibold))
                .foregroundStyle(.white)
        }
    }

    nonisolated static func initial(of name: String) -> String {
        name.trimmingCharacters(in: .whitespacesAndNewlines).first.map { String($0).uppercased() } ?? ""
    }
}
