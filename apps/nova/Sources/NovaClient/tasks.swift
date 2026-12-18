import HausAppModel
import HausModels

extension Conversation {
    func refreshTasks() {
        guard let ticket = scope.ticket else { return }
        listingTasks?.cancel()
        listingTasks = Task {
            do {
                let loaded = try await client.call(
                    TaskProcedures.listActive, ServerScopeInput(serverID: ticket.serverID))
                guard scope.isCurrent(ticket), !Task.isCancelled else { return }
                let active = HomeSidebar.openTasks(loaded).filter { $0.chatID != nil }
                let known = Set(sidebar.tasks.map(\.id))
                if messages != nil {
                    for task in active where !known.contains(task.id) {
                        if let origin = task.origin, origin.chatID == chatID, transcript.contains(origin.messageID) {
                            transcript.refreshMessage(origin.messageID)
                        }
                    }
                }
                if active != sidebar.tasks {
                    sidebar.showTasks(active)
                    reconcileTabs()
                }
                if let ready = workspaceReady {
                    workspaceReady = nil
                    ready()
                }
            } catch {
                if !Task.isCancelled { print("Active Tasks unavailable", error.localizedDescription) }
            }
        }
    }

    package func startTask() {
        guard destination == .home else { return }
        let tab = tabs.current?.id
        home.submit { [self] task in
            listingTasks?.cancel()
            sidebar.showTasks([task] + sidebar.tasks.filter { $0.id != task.id })
            if destination == .home && tabs.current?.id == tab {
                if let index = tabs.pages.firstIndex(where: { $0.destination == .task(task.id) }) {
                    navigate(.select(index))
                } else {
                    navigate(.open(.task(task.id), background: false))
                }
            } else {
                changed()
            }
            refreshTasks()
        }
    }
}
