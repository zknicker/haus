import AppKit
import Display
import HausKit
import NovaClient

enum TabMark: Int32 { case home, section, task, channel, captain, avatar }

extension Scene {
    func tabMark(_ page: Tabs.Page) -> TabMark {
        switch page.destination {
        case .home: return .home
        case .section: return .section
        case .task: return .task
        case .chat(let id):
            guard let agent = client.chats.first(where: { $0.id == id })?.captainID else { return .channel }
            return portrait(agent) == nil ? .captain : .avatar
        }
    }

    func portrait(_ agent: String?) -> NSImage? {
        guard let agent, let path = client.sidebar.agents.first(where: { $0.id == agent })?.avatarURL else { return nil }
        return portraits.images[path]
    }

    func photo(_ item: Command) -> NSImage? {
        let index = Int(item.value)
        return item.title == "sidebar-avatar" ? rowPhotos[index] : tabPhotos[index]
    }
}

extension Surface {
    func loadTabPortraits() {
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
