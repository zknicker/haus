import Foundation
import HausModels
import HausUI
import WidgetKit

/// The My Tasks widget's snapshot (specs/ios-widgets.md). The app writes the
/// reader's followed active Tasks and their faces to the App Group whenever
/// the active Tasks, the Captains, or the members change, and when it leaves
/// the foreground; the widget only reads it and never reaches the network.
extension HausStore {
    /// Captain and person faces are saved this many pixels across.
    static let widgetAvatarPixels: CGFloat = 120

    /// Schedules a write unless one is pending. Writes share the launch
    /// snapshot's window, so a burst of Task events costs one write.
    func scheduleWidgetSnapshotWrite() {
        guard widgetSnapshots != nil, !WidgetFixture.isRequested, widgetSnapshotWrite == nil else { return }
        widgetSnapshotWrite = Task { [weak self] in
            try? await Task.sleep(for: Self.launchSnapshotWriteWindow)
            guard !Task.isCancelled, let self else { return }
            widgetSnapshotWrite = nil
            await writeWidgetSnapshot()
        }
    }

    /// Writes now: the app is leaving the foreground.
    func flushWidgetSnapshot() async {
        widgetSnapshotWrite?.cancel()
        widgetSnapshotWrite = nil
        guard !WidgetFixture.isRequested else { return }
        await writeWidgetSnapshot()
    }

    /// Sign-out, or the loss of the Server the widget shows: the widget falls
    /// back to asking the reader to open Haus.
    func clearWidgetSnapshot(serverID: String? = nil) async {
        widgetSnapshotWrite?.cancel()
        widgetSnapshotWrite = nil
        await Self.removeWidgetSnapshot(serverID: serverID)
    }

    /// Deletes the snapshot, when it shows `serverID` if one is given, and
    /// supersedes every write already started. Whatever ends the session
    /// calls it, including an expired or revoked session no Store saw end.
    static func removeWidgetSnapshot(serverID: String? = nil) async {
        guard let store = WidgetSnapshotStore.appGroup else { return }
        if let serverID, store.load()?.serverID != serverID { return }
        do {
            if try await store.clear() {
                WidgetCenter.shared.reloadTimelines(ofKind: WidgetSnapshot.myTasksKind)
            }
        } catch {
            logger.error("Clearing the widget snapshot failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private func writeWidgetSnapshot() async {
        guard let widgetSnapshots, let serverID = activeServer?.id, let active = tasks.activeTasks else { return }
        let write = widgetSnapshots.startWrite()
        var avatarURLs: [String: URL] = [:]
        let snapshot = WidgetSnapshot.myTasks(active.map { tasks.record(taskID: $0.id) ?? $0 }, serverID: serverID) { task in
            let (lead, url) = widgetLead(for: task)
            if let file = lead.avatarFile, let url { avatarURLs[file] = url }
            return lead
        }
        var avatars: [String: Data] = [:]
        for file in await widgetSnapshots.missingAvatars(snapshot) {
            guard let url = avatarURLs[file],
                  let data = await AvatarImageCache.shared.pngThumbnail(for: url, pixelSide: Self.widgetAvatarPixels)
            else { continue }
            avatars[file] = data
        }
        guard scope.isActive(serverID) else { return }
        do {
            if try await widgetSnapshots.save(snapshot, avatars: avatars, write: write) {
                WidgetCenter.shared.reloadTimelines(ofKind: WidgetSnapshot.myTasksKind)
            }
        } catch {
            Self.logger.error("Writing the widget snapshot failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// A crew Task leads with its Captain; one a person started, with them.
    private func widgetLead(for task: TaskRecord) -> (WidgetTaskLead, URL?) {
        if let agentID = task.captainID ?? task.createdBy.agentID {
            let agent = agentsByID[agentID]
            let url = resolvedAvatarURL(agent?.avatarURL)
            let lead = WidgetTaskLead(
                kind: .captain,
                id: agentID,
                name: agent?.displayName ?? "Former Captain",
                avatarFile: url.map(WidgetTaskLead.avatarFileName)
            )
            return (lead, url)
        }
        let userID = task.createdBy.userID ?? ""
        let member = membersByID[userID]
        let url = resolvedAvatarURL(member?.avatarURL)
        let lead = WidgetTaskLead(
            kind: .person,
            id: userID,
            name: member?.displayName ?? member?.handle ?? "Former member",
            avatarFile: url.map(WidgetTaskLead.avatarFileName)
        )
        return (lead, url)
    }
}
