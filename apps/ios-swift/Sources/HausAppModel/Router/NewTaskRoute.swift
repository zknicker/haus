extension HausRouter {
    /// Starting a Task: beside a split tab's list, the New Task screen
    /// becomes the selection; stacked, the Ask anything sheet opens over
    /// the tab (specs/ios-app.md, iPhone Duo).
    public func composeTask() {
        if layout == .split {
            open(.newTask)
        } else {
            present(.askAnything)
        }
    }

    /// The Task the New Task screen started takes the screen's place in the
    /// tab that holds it. With no such screen left, it opens as from outside.
    public func openStartedTask(_ taskID: String) {
        let route = HausRoute.task(taskID: taskID)
        let holders = [selectedTab] + HausTab.allCases.filter { $0 != selectedTab }
        guard let tab = holders.first(where: { path($0).last == .newTask }) else {
            open(route, from: .outside)
            return
        }
        dismissSheet()
        selectedTab = tab
        setPath(path(tab).dropLast() + [route], for: tab)
    }
}
