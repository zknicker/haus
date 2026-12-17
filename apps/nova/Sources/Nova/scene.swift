import AppKit
import Bridge
import Display
import HausKit
import NovaClient

enum Action: Int32 { case channel, reload, transcript, editor, send }
extension Command { var action: Action { Action(rawValue: option)! } }

@MainActor final class Scene: DisplayScene {
    let client: Conversation
    private var state = Workspace()
    private(set) var items = [Command]()
    private(set) var controls = [Command]()
    private(set) var size = CGSize(width: 1140, height: 762)
    private(set) var light: Int32 = 1
    var focus: String?
    var pressed: String?
    var hover: String?

    init(_ client: Conversation) { self.client = client }

    func rebuild(size: CGSize, appearance: NSAppearance, scroll: Int32 = 0) {
        self.size = size
        light = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? 0 : 1
        state.selected = Int32(client.channels.firstIndex { $0.id == client.selected?.id } ?? -1)
        state.channels = Int32(client.channels.count)
        state.first += scroll
        state.connection =
            switch client.connection {
            case .starting: 0
            case .live: 1
            case .reconnecting: 2
            case .stopped: 3
            }
        state.messages = Int32(client.messages?.count ?? -1)
        state.read_failed = client.readFailed ? 1 : 0
        let draft = client.draft
        if draft.failed {
            state.composer = 3
        } else if draft.sending {
            state.composer = 2
        } else {
            state.composer = draft.canSend ? 1 : 0
        }
        var buffer = [Command](repeating: Command(), count: 128)
        var capacity = Int32(buffer.count)
        let count = nova_scene(&state, Float(size.width), Float(size.height), &buffer, capacity)
        if count > capacity {
            capacity = count
            buffer = [Command](repeating: Command(), count: Int(count))
            _ = nova_scene(&state, Float(size.width), Float(size.height), &buffer, capacity)
        }
        items = Array(buffer.prefix(Int(count)))
        controls = items.filter { $0.type == .target }
    }

    func text(_ item: Command) -> String {
        guard item.type == .value else { return item.title }
        switch item.title {
        case "channel": return channelName(Int(item.value))
        case "title": return channelName(Int(state.selected))
        case "server": return client.server?.displayName ?? "Haus"
        default: preconditionFailure(item.title)
        }
    }

    func identifier(_ item: Command) -> String {
        item.action == .channel ? "#" + channelName(Int(item.value)) : item.title
    }

    private func channelName(_ index: Int) -> String {
        let channel = client.channels[index]
        return channel.name ?? channel.id
    }
}
