import CoreGraphics

/// Where a reveal rests on one part of a tall row, in the flipped table's
/// coordinates: a row's `maxY` is its visual top, and the table's top inset is
/// the visual bottom clearance.
struct TranscriptPartLanding: Equatable {
    let rowMaxY: CGFloat
    let part: CGRect
    let boundsHeight: CGFloat
    let bottomClearance: CGFloat
    let topClearance: CGFloat
    let contentHeight: CGFloat

    var offsetY: CGFloat {
        let readable = boundsHeight - bottomClearance - topClearance
        let target = part.height > readable
            ? rowMaxY - part.minY - boundsHeight + topClearance
            : rowMaxY - part.midY - bottomClearance - readable / 2
        let rest = -bottomClearance
        return max(rest, min(target, max(rest, contentHeight - boundsHeight + topClearance)))
    }
}
