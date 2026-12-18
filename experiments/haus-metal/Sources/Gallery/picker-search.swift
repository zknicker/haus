import AppKit

extension GalleryView {
    /// Routes the shared list's callbacks to the Gallery scene.
    func bindMenu(_ menu: GalleryMenu) {
        let list = menu.list
        list.onCommit = { [weak self, weak menu] index in
            guard let self, let menu, activeMenu === menu else { return }
            commitMenu(index)
        }
        list.onDismiss = { [weak self, weak menu] dismissal in
            guard let self, let menu, activeMenu === menu else { return }
            closeMenu()
            if case .tab(let backwards) = dismissal { moveFocus(backwards: backwards) }
        }
        list.onInput = { [weak self] in self?.scene.keyboardNavigation = true }
        list.onPlace = { [weak self] in self?.placeMenu() }
        list.onFilter = { [weak self] in self?.updateAccessibility() }
        list.announce = { [weak self] in self?.announce($0) }
        menu.effort?.onChange = { [weak self, weak menu] value in
            guard let self, let menu, activeMenu === menu else { return }
            scene.send(.effort, Int32(value))
        }
    }
}
