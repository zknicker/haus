import Foundation
import HausModels
import WidgetKit

/// The Decisions widget's snapshot in the App Group. Whatever ends access to
/// a Server's data clears it, so the widget falls back to its empty state.
extension HausStore {
    /// Deletes the snapshot, when it shows `serverID` if one is given.
    /// Whatever ends the session calls it, including an expired or revoked
    /// session no Store saw end.
    static func removeDecisionsSnapshot(serverID: String? = nil) async {
        guard let store = DecisionsSnapshotStore.appGroup else { return }
        if let serverID, store.load()?.serverID != serverID { return }
        do {
            if try store.clear() {
                WidgetCenter.shared.reloadTimelines(ofKind: DecisionsSnapshot.kind)
            }
        } catch {
            logger.error("Clearing the Decisions snapshot failed: \(error.localizedDescription, privacy: .public)")
        }
    }
}
