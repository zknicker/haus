import HausModels
import SwiftUI

/// What a Captain's long-press menu reads: its actions, the viewer's folders,
/// and how to ask for a folder name.
struct CaptainMenuContext {
    let actions: CaptainTileActions
    let captains: HomeCaptainsPresentation
    let prompt: (CaptainFolderPrompt) -> Void
}

/// Where a Captain sits in Home: a pinned tile, or a row (loose or filed).
enum CaptainMenuPlacement {
    case tile
    case row
}

extension View {
    /// A Captain's long press: a peek of its chat over the desktop sidebar's
    /// menu. Unpin on a tile; Pin and Move to folder on a row; then Profile,
    /// Automations, and Stop.
    func captainMenu(
        _ tile: CaptainTilePresentation,
        placement: CaptainMenuPlacement,
        context: CaptainMenuContext,
        cornerRadius: CGFloat = HausDensity.selectionRadius
    ) -> some View {
        modifier(CaptainMenu(tile: tile, placement: placement, context: context, cornerRadius: cornerRadius))
    }
}

private struct CaptainMenu: ViewModifier {
    let tile: CaptainTilePresentation
    let placement: CaptainMenuPlacement
    let context: CaptainMenuContext
    let cornerRadius: CGFloat

    @Environment(\.captainStop) private var captainStop
    @Environment(\.openCaptainProfile) private var openCaptainProfile
    @State private var stopTarget: CaptainStopTarget?

    func body(content: Content) -> some View {
        content
            .rowPeek(RowPeek(
                target: .captain(tile.id),
                menu: { CaptainMenuItems.groups(for: tile, placement: placement, context: context, actions: menuActions) },
                open: { context.actions.open(tile.captain) },
                cornerRadius: cornerRadius
            ))
            .captainStopConfirmation($stopTarget)
            .accessibilityElement(children: .combine)
            .accessibilityLabel(tile.captain.name)
            .accessibilityValue(tile.accessibilityState)
            .accessibilityHint("Opens the DM")
    }

    private var menuActions: CaptainMenuItems.Actions {
        CaptainMenuItems.Actions(
            openProfile: openCaptainProfile.map { open in { open(tile.id) } },
            stopPhase: captainStop?.phase(tile.id),
            stop: { stopTarget = CaptainStopTarget(id: tile.id, name: tile.captain.name) }
        )
    }
}

/// The menu as data: organisation first, then Profile and Automations, then
/// Stop, red and last.
enum CaptainMenuItems {
    struct Actions {
        let openProfile: (() -> Void)?
        let stopPhase: CaptainStopPhase?
        let stop: () -> Void
    }

    static func groups(
        for tile: CaptainTilePresentation,
        placement: CaptainMenuPlacement,
        context: CaptainMenuContext,
        actions: Actions
    ) -> [[RowMenuItem]] {
        let organization = context.actions.organization
        let filing: [RowMenuItem] = switch placement {
        case .tile:
            [.action("Unpin", systemImage: "pin.slash") { organization.setPinned(tile.id, false) }]
        case .row:
            [
                .action("Pin", systemImage: "pin") { organization.setPinned(tile.id, true) },
                folderSubmenu(tile.id, context: context),
            ]
        }
        var places: [RowMenuItem] = []
        if let openProfile = actions.openProfile {
            places.append(.action("Profile", systemImage: "person.crop.square", perform: openProfile))
        }
        places.append(.action("Automations", systemImage: "clock.arrow.circlepath") {
            context.actions.openAutomations(tile.captain)
        })
        let stopping: [RowMenuItem] = actions.stopPhase.map { phase in
            let isActionable = CaptainStopCopy.isActionable(phase)
            return [.action(
                CaptainStopCopy.title(phase),
                systemImage: CaptainStopCopy.systemImage(phase),
                isDestructive: isActionable,
                isDisabled: !isActionable,
                perform: actions.stop
            )]
        } ?? []
        return [filing, places, stopping]
    }

    /// Move to folder: every folder with the current one ticked, then New
    /// folder…, and Remove from folder while the Captain is filed.
    private static func folderSubmenu(_ agentID: String, context: CaptainMenuContext) -> RowMenuItem {
        let current = context.captains.folderID(of: agentID)
        let organization = context.actions.organization
        let folders: [RowMenuItem] = context.captains.folders.map { folder in
            .action(folder.name, isChecked: folder.id == current) {
                if folder.id != current { organization.move(agentID, folder.id) }
            }
        }
        var filing: [RowMenuItem] = [
            .action("New folder…", systemImage: "folder.badge.plus") { context.prompt(.create(agentID: agentID)) },
        ]
        if current != nil {
            filing.append(.action("Remove from folder", systemImage: "folder.badge.minus") { organization.move(agentID, nil) })
        }
        return .submenu("Move to folder", systemImage: "folder", groups: [folders, filing])
    }
}

extension CaptainTilePresentation {
    var accessibilityState: String {
        [
            isWorking ? "Working" : nil,
            isUnread ? "Unread" : nil,
            isResting ? "Away" : nil,
        ]
        .compactMap(\.self)
        .joined(separator: ", ")
    }
}
