import SwiftUI

/// Home's Captains section as list rows (`captain-section.tsx`): the
/// Captains label with its `…` menu (New folder), the loose rows, then each
/// folder's label over its rows.
struct CaptainSections: View {
    let menu: CaptainMenuContext
    let selectedID: String?
    @Binding var isCollapsed: Bool

    private var captains: HomeCaptainsPresentation { menu.captains }

    var body: some View {
        HomeSectionLabel("Captains", isCollapsed: $isCollapsed) {
            Button("New folder", systemImage: "folder.badge.plus") { menu.prompt(.create(agentID: nil)) }
        }
        .hausSectionLabelRow()
        if !isCollapsed {
            ForEach(captains.loose) { row($0) }
            ForEach(captains.folders) { folder in
                CaptainFolderRows(folder: folder, serverID: captains.serverID, menu: menu) { row($0) }
            }
        }
    }

    private func row(_ tile: CaptainTilePresentation) -> some View {
        Button { menu.actions.open(tile.captain) } label: {
            CaptainRow(tile: tile).hausRowPadding()
        }
        .buttonStyle(.plain)
        .captainMenu(tile, context: menu)
        .hausSelectableRow(tile.id == selectedID)
    }
}

/// One folder's label over its rows. The fold is kept on this device per
/// Server and folder; the label's long press offers Rename and Delete folder.
private struct CaptainFolderRows<Row: View>: View {
    let folder: CaptainFolderPresentation
    let menu: CaptainMenuContext
    let row: (CaptainTilePresentation) -> Row

    @AppStorage private var isCollapsed: Bool

    init(
        folder: CaptainFolderPresentation,
        serverID: String,
        menu: CaptainMenuContext,
        @ViewBuilder row: @escaping (CaptainTilePresentation) -> Row
    ) {
        self.folder = folder
        self.menu = menu
        self.row = row
        _isCollapsed = AppStorage(wrappedValue: false, CaptainFolderFold.key(serverID: serverID, folderID: folder.id))
    }

    var body: some View {
        folderLabel
            .hausSectionLabelRow()
        if !isCollapsed {
            ForEach(folder.captains) { row($0) }
        }
    }
}

extension CaptainFolderRows {
    var folderLabel: some View {
        var label = HomeSectionLabel(folder.name, tone: .folder, isCollapsed: $isCollapsed)
        label.titleMenu = AnyView(Group {
            Button("Rename", systemImage: "pencil") {
                menu.prompt(.rename(folderID: folder.id, name: folder.name))
            }
            Button("Delete folder", systemImage: "trash", role: .destructive) {
                menu.actions.organization.deleteFolder(folder.id)
            }
        })
        return label
    }
}

/// Where a Captain folder's fold is kept in `UserDefaults`.
enum CaptainFolderFold {
    static let keyPrefix = "haus.captainFolder.collapsed."

    static func key(serverID: String, folderID: String) -> String {
        "\(keyPrefix)\(serverID).\(folderID)"
    }
}
