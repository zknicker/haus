import HausModels

/// Keeps the system's split column on the column Haus shows. The system can
/// move its column on its own: it writes a new visibility (a turn to inner
/// portrait), or keeps the full list on screen through a change it made while
/// its tab was hidden. SwiftUI pushes a visibility only when the value
/// changes, and the rail and hidden share one (`.detailOnly`), so a drifted
/// split stayed wrong: the full list beside the rail, or a list stuck full
/// while Show list offered it back. A drift remounts the split from Haus's
/// state, at most once for each column shown, so a system that insists never
/// loops.
public struct SplitColumnSync: Hashable, Sendable {
    /// The split's identity; a new one remounts it.
    public private(set) var epoch = 0
    private var resynced: ListColumn?

    public init() {}

    /// The system's column no longer matches `shown`.
    public mutating func drifted(from shown: ListColumn) {
        guard resynced != shown else { return }
        resynced = shown
        epoch += 1
    }

    /// Haus moved to another column, so a later drift may remount again.
    public mutating func shownChanged() {
        resynced = nil
    }
}
