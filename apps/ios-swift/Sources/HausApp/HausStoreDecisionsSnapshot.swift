import Foundation
import HausModels
import HausUI
import WidgetKit

/// The Decisions widget's snapshot (specs/ios-widgets.md). The app writes the
/// viewer's open Decisions and the askers' faces to the App Group whenever
/// the open Decisions, the Captains, or the members change, and when it
/// leaves the foreground; the widget only reads it and never reaches the
/// network. Whatever ends access to a Server's data clears it.
extension HausStore {
    /// Faces are saved this many pixels across.
    static let widgetAvatarPixels: CGFloat = 120

    /// Schedules a write unless one is pending. Writes share the launch
    /// snapshot's window, so a burst of changes costs one write.
    func scheduleDecisionsSnapshotWrite() {
        guard DecisionsSnapshotStore.appGroup != nil, !WidgetFixture.isRequested, decisionsSnapshotWrite == nil else { return }
        decisionsSnapshotWrite = Task { [weak self] in
            try? await Task.sleep(for: Self.launchSnapshotWriteWindow)
            guard !Task.isCancelled, let self else { return }
            decisionsSnapshotWrite = nil
            await writeDecisionsSnapshot()
        }
    }

    /// Writes now: the app is leaving the foreground.
    func flushDecisionsSnapshot() async {
        decisionsSnapshotWrite?.cancel()
        decisionsSnapshotWrite = nil
        guard !WidgetFixture.isRequested else { return }
        await writeDecisionsSnapshot()
    }

    /// Deletes the snapshot, when it shows `serverID` if one is given, and
    /// supersedes every write already started. Whatever ends the session
    /// calls it, including an expired or revoked session no Store saw end.
    static func removeDecisionsSnapshot(serverID: String? = nil) async {
        guard let store = DecisionsSnapshotStore.appGroup else { return }
        if let serverID, store.load()?.serverID != serverID { return }
        do {
            if try await store.clear() {
                WidgetCenter.shared.reloadTimelines(ofKind: DecisionsSnapshot.kind)
            }
        } catch {
            logger.error("Clearing the Decisions snapshot failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// Sign-out or the loss of the Server the widget shows: no pending write
    /// may land after the clear.
    func clearDecisionsSnapshot(serverID: String? = nil) async {
        decisionsSnapshotWrite?.cancel()
        decisionsSnapshotWrite = nil
        await Self.removeDecisionsSnapshot(serverID: serverID)
    }

    private func writeDecisionsSnapshot() async {
        guard let store = DecisionsSnapshotStore.appGroup,
              let serverID = activeServer?.id,
              let open = decisions.open
        else { return }
        let write = store.startWrite()
        var avatarURLs: [String: URL] = [:]
        let cards = open.map { open in
            let asker = decisionPresentation(open).asker
            let file = asker.author.avatarURL.map(DecisionsSnapshot.avatarFileName)
            if let file, let url = asker.author.avatarURL { avatarURLs[file] = url }
            let due = DecisionDue(dueAt: open.decision.dueAt, now: .now)
            return DecisionCard(
                id: open.decision.id,
                captainID: asker.author.id,
                asker: asker.label,
                avatarFile: file,
                question: open.decision.question,
                due: due?.label,
                isPastDue: due?.isPast ?? false,
                isCrew: asker.isCrew,
                createdAt: open.decision.createdAt
            )
        }
        let snapshot = DecisionsSnapshot(serverID: serverID, decisions: cards)
        var avatars: [String: Data] = [:]
        for file in await store.missingAvatars(snapshot) {
            guard let url = avatarURLs[file],
                  let data = await AvatarImageCache.shared.pngThumbnail(for: url, pixelSide: Self.widgetAvatarPixels)
            else { continue }
            avatars[file] = data
        }
        guard scope.isActive(serverID) else { return }
        do {
            if try await store.save(snapshot, avatars: avatars, write: write) {
                WidgetCenter.shared.reloadTimelines(ofKind: DecisionsSnapshot.kind)
            }
        } catch {
            Self.logger.error("Writing the Decisions snapshot failed: \(error.localizedDescription, privacy: .public)")
        }
    }
}
