import AppKit
import Bridge
import Display
import HausKit
import NovaClient
import WebKit

enum Action: Int32 {
    case sidebar, reload, transcript, editor, send, selectTab, closeTab, back, forward
    case selectPage, closePage, reloadPage, webContent, divider, newTab, prompt, pick, start
    case section, toggleSidebar, commands, attach, files, cancelReply, restore, discard, newMenu
    case filter, sectionEntry, account, newPage, sidebarWidth, rowMenu
}
extension Command { var action: Action { Action(rawValue: option)! } }

@MainActor final class Scene: DisplayScene {
    let client: Conversation
    var tabs: Tabs { client.tabs }
    let browser = Browser()
    lazy var newTabPage = NewTabPage(browser: browser)
    let portraits = TranscriptMedia()
    private(set) var tabPhotos: [Int: NSImage] = [:]
    private(set) var rowPhotos: [Int: NSImage] = [:]
    var webFocused = false
    var sidebarHidden = false
    var sectionScroll: Int32 = 0
    var tabCount: Int { webFocused ? browser.pages.count : tabs.pages.count }
    var activeTab: Int { webFocused ? browser.active : tabs.active }
    var canBack: Bool { hasHistory(back: true) }
    var canForward: Bool { hasHistory(back: false) }
    var minimumWidth: CGFloat { CGFloat(state.minimum_width) }
    var divider: Float = 0
    var panesSwapped = false
    private var state = Workspace()
    private(set) var rows: [Sidebar.Row] = []
    private(set) var items = [Command]()
    private(set) var controls = [Command]()
    private(set) var size = CGSize(width: 1240, height: 800)
    private(set) var light: Int32 = 1
    var editorHeight: Float = 0
    private(set) var editorViewport: CGFloat = 0
    private(set) var recoveries = [Conversation.FailedSend]()
    private var previews = [String]()
    private(set) var recoveryTitle: String?
    var chatNotice: String? {
        client.draft.attachmentError ?? client.draft.sendError ?? client.messageActionError
            ?? (state.recovery_failed != 0 ? "Couldn’t send. Restore the message to try again." : nil)
    }
    var focus: String?
    var composerFocused = false
    var keyboardNavigation = true
    var focusRing: String? { keyboardNavigation ? focus : nil }
    var pressed: String?
    var hover: String?

    init(_ client: Conversation) { self.client = client }

    func rebuild(size: CGSize, appearance: NSAppearance, scroll: Int32 = 0) {
        self.size = size
        light = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? 0 : 1
        let sidebar = client.sidebar
        let previous = Int(state.lifted)
        let returning = rows.indices.contains(previous) ? rows[previous].chat?.id : nil
        rows = sidebar.rows
        rowPhotos.removeAll(keepingCapacity: true)
        let entries = rows.enumerated().map { index, row -> SidebarRow in
            switch row {
            case .chat(let chat):
                rowPhotos[index] = portrait(chat.captainID) ?? projectMark(chat, size: 24)
                return SidebarRow(
                    kind: chat.captainID == nil ? (rowPhotos[index] == nil ? 0 : 6) : (rowPhotos[index] == nil ? 1 : 5),
                    unread: Int32(clamping: chat.unreadCount), folded: 0)
            case .task(let task):
                return SidebarRow(kind: task.activity == .working ? 7 : 4, unread: Int32(clamping: sidebar.unreadCount(row)), folded: 0)
            case .tasks: return SidebarRow(kind: 2, unread: 0, folded: sidebar.isFolded("tasks") ? 1 : 0)
            case .captains:
                return SidebarRow(kind: 2, unread: 0, folded: sidebar.isFolded("captains") ? 1 : 0)
            case .folder(let folder):
                return SidebarRow(kind: 3, unread: 0, folded: sidebar.isFolded(folder.id) ? 1 : 0)
            }
        }
        state.rows = Int32(rows.count)
        func index(_ id: String?) -> Int32 {
            guard let id else { return -1 }
            return Int32(rows.firstIndex { $0.chat?.id == id } ?? -1)
        }
        state.selected = Int32(
            rows.firstIndex { $0.destination != nil && $0.destination == client.destination } ?? -1)
        state.lifted = index(sidebar.lifted)
        state.reveal = index(sidebar.lifted ?? returning)
        state.first += scroll
        state.tabs = Int32(tabs.pages.count)
        state.active = Int32(tabs.active)
        let page = browser.current
        state.pages = Int32(browser.pages.count)
        state.page = Int32(browser.active)
        state.web_focused = webFocused ? 1 : 0
        state.page_loading = page?.isLoading == true ? 1 : 0
        state.page_failed = page?.failed == true ? 1 : 0
        state.divider = divider
        state.swapped = panesSwapped ? 1 : 0
        state.back = canBack ? 1 : 0
        state.forward = canForward ? 1 : 0
        state.connection =
            switch client.connection {
            case .starting: 0
            case .live: 1
            case .reconnecting: 2
            case .stopped: 3
            }
        state.messages = Int32(client.messages?.count ?? -1)
        state.read_failed = client.readFailed ? 1 : 0
        state.task = client.selectedTask != nil ? 1 : 0
        state.is_home = client.destination == .home ? 1 : 0
        state.account = accountPhoto == nil ? 0 : 1
        state.new_page = client.destination == .newTab ? 1 : 0
        state.sidebar_width = Float(sidebarWidth)
        state.hidden = sidebarHidden ? 1 : 0
        let sections = client.sections
        let route = sections.current?.rawValue ?? -1
        if state.route != route { sectionScroll = 0 }
        state.rail = sections.current?.railItem.rawValue ?? -1
        state.route = route
        state.section_rows = Int32(sections.rows?.count ?? -1)
        state.section_first = sectionScroll
        state.section_failed = sections.failed ? 1 : 0
        let home = client.home
        state.sending = home.submitting ? 1 : 0
        if client.destination == .home {
            withUnsafeMutableBytes(of: &state.picker_widths) { buffer in
                let widths = buffer.bindMemory(to: Float.self)
                for choice in Home.Picker.allCases {
                    widths[Int(choice.rawValue)] = KitMetrics.labelWidth(home.label(choice))
                }
            }
            state.enabled = home.canStart ? 1 : 0
            state.projects_available = home.options(.project).contains { $0.id != nil && $0.enabled } ? 1 : 0
            state.machines_available = home.options(.machine).contains { $0.id != nil && $0.enabled } ? 1 : 0
            state.notice = home.notice == nil ? 0 : home.failure == nil ? 1 : 2
            state.models_available = home.options(.model).isEmpty ? 0 : 1
            state.branch = home.selected(.repo)?.id == nil ? 0 : home.options(.branch).isEmpty ? 1 : 2
        }
        let draft = client.draft
        state.read_only = client.selected?.isReadOnly == true ? 1 : 0
        state.replying = draft.replyTarget == nil ? 0 : 1
        state.attachments = draft.attachments.isEmpty && !draft.preparingAttachments ? 0 : 1
        if state.messages <= 0 && !client.pendingSends.isEmpty { state.messages = 1 }
        projectRecoveries()
        state.restore_disabled = draft.sending || draft.preparingAttachments ? 1 : 0
        state.chat_notice = chatNotice == nil ? 0 : 1
        state.editor_height = editorHeight
        if draft.failed {
            state.composer = 3
        } else if draft.sending {
            state.composer = 2
        } else {
            state.composer = draft.canSend ? 1 : 0
        }
        var buffer = [Command](repeating: Command(), count: 128)
        var capacity = Int32(buffer.count)
        tabPhotos.removeAll(keepingCapacity: true)
        let marks = tabs.pages.enumerated().map { index, page in
            if case .chat(let id) = page.destination, let chat = client.chats.first(where: { $0.id == id }) {
                tabPhotos[index] = portrait(chat.captainID) ?? projectMark(chat, size: 20)
            }
            return (tabPhotos[index] == nil ? tabMark(page) : .avatar).rawValue
        }
        let count = nova_scene(&state, entries, marks, Float(size.width), Float(size.height), &buffer, capacity)
        if count > capacity {
            capacity = count
            buffer = [Command](repeating: Command(), count: Int(count))
            _ = nova_scene(&state, entries, marks, Float(size.width), Float(size.height), &buffer, capacity)
        }
        sectionScroll = state.section_first
        items = Array(buffer.prefix(Int(count)))
        controls = items.filter { $0.type == .target || $0.type == .disabled }
    }

    private func projectRecoveries() {
        let drafts = client.failedSends
        guard drafts.map(\.id) != recoveries.map(\.id) else { return }
        recoveries = drafts
        let failed = drafts.count(where: { $0.error != nil })
        state.recovery = Int32(drafts.count)
        state.recovery_failed = Int32(failed)
        previews = drafts.map { draft in
            let caption = ComposerMentionText.preview(draft.text).trimmingCharacters(in: .whitespacesAndNewlines)
            return caption.isEmpty ? draft.attachments.map(\.filename).joined(separator: ", ") : caption
        }
        state.recovery_width = previews.map { KitMetrics.labelWidth($0) }.max() ?? 0
        if drafts.isEmpty { recoveryTitle = nil }
        else if failed == 0 { recoveryTitle = drafts.count == 1 ? "Saved draft" : "\(drafts.count) saved drafts" }
        else if failed != drafts.count { recoveryTitle = "Failed messages and saved drafts" }
        else { recoveryTitle = failed == 1 ? "A message failed to send." : "\(failed) messages failed to send." }
    }

    func projectComposer(_ motion: ComposerMotion, animate: Bool = false, advance: Float? = nil) {
        if let advance { motion.advance(advance, in: &items) }
        else {
            editorViewport = controls.first { $0.action == .editor }?.bounds.height ?? 0
            motion.prepare(&items, animate: animate)
        }
        controls = items.filter { $0.type == .target || $0.type == .disabled }
    }

    func text(_ item: Command) -> String {
        if item.type == .composerReply { return client.draft.replyTarget?.author.name ?? "" }
        guard item.type == .value else { return item.title }
        switch item.title {
        case "row":
            let row = rows[Int(item.value)]
            return row.chat?.kind == .channel ? row.chat?.name ?? row.title : row.title
        case "section": return Section(rawValue: item.value)!.title
        case "entry": return client.sections.rows![Int(item.value)].title
        case "detail": return client.sections.rows![Int(item.value)].detail
        case "filter": return client.sections.activity.filterTitle
        case "tab":
            let i = Int(item.value)
            if case .chat(let id) = tabs.pages[i].destination, let chat = client.chats.first(where: { $0.id == id }),
                chat.kind == .channel, let name = chat.name { return name }
            return tabName(i)
        case "page": return browser.pages[Int(item.value)].label
        case "address": return browser.current?.document?.address ?? ""
        case "unread":
            let count = client.sidebar.unreadCount(rows[Int(item.value)])
            return count > 99 ? "99+" : String(count)
        case "choice": return client.home.label(Home.Picker(rawValue: item.value)!)
        case "notice": return client.home.notice ?? ""
        case "chat-notice": return chatNotice ?? ""
        case "recovery": return recoveryTitle ?? ""
        case "draft": return previews[Int(item.value)]
        case "task":
            guard let task = client.selectedTask else { return "" }
            return "\(task.shortID)   \(task.title)"
        default: preconditionFailure(item.title)
        }
    }

    func recoveryPreview(_ item: Command) -> String { previews[Int(item.value)] }

    func identifier(_ item: Command) -> String {
        let index = Int(item.value)
        let entity: String
        switch item.action {
        case .divider: return "pane-divider"
        case .sidebarWidth: return "sidebar-divider"
        case .sectionEntry: entity = "entry/" + client.sections.rows![index].id
        case .restore, .discard: entity = recoveries[index].id
        case .sidebar, .rowMenu:
            entity = switch rows[index] {
            case .chat(let chat): "chat/" + chat.id
            case .task(let task): "task/" + task.id
            case .tasks: "tasks"
            case .captains: "captains"
            case .folder(let folder): "folder/" + folder.id
            }
        case .selectTab, .closeTab: entity = tabs.pages[index].id.uuidString
        case .selectPage, .closePage: entity = browser.pages[index].pageID.uuidString
        default: return KitControlID(item.option, role: item.role, value: item.control_key == 0 ? item.value : item.control_key).rawValue
        }
        return KitControlID(item.option, entity: entity).rawValue
    }

    func label(_ item: Command) -> String {
        switch item.action {
        case .restore, .discard:
            item.title + (recoveries[Int(item.value)].error == nil ? " saved draft" : " failed message")
        case .pick:
            Home.Picker(rawValue: item.value)!.title + " · "
                + client.home.label(Home.Picker(rawValue: item.value)!)
        case .section: Section(rawValue: item.value)!.title
        case .sectionEntry: client.sections.rows![Int(item.value)].accessibilityLabel
        case .sidebar: rows[Int(item.value)].title
        case .rowMenu: "More options for " + rows[Int(item.value)].title
        case .selectPage, .closePage: item.title + " " + browser.pages[Int(item.value)].label
        case .selectTab, .closeTab: item.title + " " + tabName(Int(item.value))
        default: item.title
        }
    }

    private func tabName(_ index: Int) -> String {
        switch tabs.pages[index].destination {
        case .home: "Home"
        case .newTab: newTabPage.label(for: tabs.pages[index].id)
        case .section(let section): section.title
        case .chat(let id): client.chats.first { $0.id == id }?.sidebarTitle ?? id
        case .task(let id): client.sidebar.tasks.first { $0.id == id }?.title ?? id
        }
    }
}
