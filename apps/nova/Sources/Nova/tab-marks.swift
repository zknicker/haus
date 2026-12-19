import AppKit
import Display
import HausKit
import NovaClient

enum TabMark: Int32 { case home, section, task, channel, captain, avatar, web, inbox, work, drive, activity }

extension Scene {
    func tabMark(_ page: Tabs.Page) -> TabMark {
        switch page.destination {
        case .home: return .home
        case .newTab: return .web
        case .section(.inbox): return .inbox
        case .section(.issues): return .work
        case .section(.tasks): return .task
        case .section(.drive): return .drive
        case .section(.activity): return .activity
        case .task: return .task
        case .chat(let id):
            return client.chats.first(where: { $0.id == id })?.captainID == nil ? .channel : .captain
        }
    }

    func portrait(_ agent: String?) -> NSImage? {
        guard let agent, let path = client.sidebar.agents.first(where: { $0.id == agent })?.avatarURL else { return nil }
        return portraits.images[path]
    }

    var accountPhoto: NSImage? {
        client.sidebar.viewerAvatar.flatMap { portraits.images[$0] }
    }

    func photo(_ item: Command) -> NSImage? {
        let index = Int(item.value)
        switch item.title {
        case "sidebar-avatar": return rowPhotos[index]
        case "account": return accountPhoto
        default: return tabPhotos[index]
        }
    }
}

extension Surface {
    func loadTabPortraits() {
        ProjectMarks.shared.load(into: self)
        if let path = client.sidebar.viewerAvatar {
            scene.portraits.load(path, into: self) { [client] in try await client.avatar(path) }
        }
        for item in scene.controls where item.action == .selectTab || item.action == .sidebar {
            let index = Int(item.value)
            let destination = item.action == .selectTab ? scene.tabs.pages[index].destination : scene.rows[index].destination
            guard case .chat(let id) = destination,
                let agent = client.chats.first(where: { $0.id == id })?.captainID,
                let path = client.sidebar.agents.first(where: { $0.id == agent })?.avatarURL else { continue }
            scene.portraits.load(path, into: self) { [client] in try await client.avatar(path) }
        }
    }
}
