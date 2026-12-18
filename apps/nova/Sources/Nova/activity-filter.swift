import AppKit
import Display
import HausKit
import NovaClient

extension Surface {
    static let everyCaptain = "activity.filter.all"

    var activityFilterTarget: Command? { scene.controls.first { $0.action == .filter } }

    /// The Captain filter is an AppKit popup over the Odin-drawn control; AppKit owns its menu,
    /// keyboard behavior and accessibility.
    func alignActivityFilter() {
        let picker = captainFilter
        if picker.superview == nil { installActivityFilter() }
        let covered = !commands.isHidden || actions.modal || !viewer.isHidden || activeDialog != nil
        let target = activityFilterTarget
        picker.isHidden = target == nil || covered
        guard let target else {
            picker.isEnabled = false
            releaseActivityFilterFocus()
            return
        }
        let activity = client.sections.activity
        let id = scene.identifier(target)
        picker.identifier = .init(id)
        picker.setAccessibilityIdentifier(id)
        picker.frame = target.bounds
        picker.toolTip = "Filter by Captain"
        let options = [KitPicker.Option(id: Self.everyCaptain, title: "All Captains")]
            + activity.captains.map { KitPicker.Option(id: $0.id, title: $0.name) }
        picker.update(options: options, selectedID: activity.captainID ?? Self.everyCaptain,
            enabled: !covered && target.type == .target)
        if covered { releaseActivityFilterFocus() }
    }

    func openActivity(id: String) {
        guard activeDialog == nil, client.sections.current == .activity,
            let turn = client.sections.activity.turn(id) else { return }
        let dialog = ActivityDialog(turn, activity: client.sections.activity)
        dialog.open(in: self)
        refresh()
    }

    private func installActivityFilter() {
        let picker = captainFilter
        picker.isHidden = true
        picker.isEnabled = false
        picker.onChange = { [weak self] id in
            self?.client.filterActivity(id == Self.everyCaptain ? nil : id)
        }
        picker.onFocus = { [weak self, weak picker] focused, keyboard in
            guard let self, let id = picker?.identifier?.rawValue else { return }
            if focused {
                scene.focus = id
                scene.keyboardNavigation = keyboard
            } else if scene.focus == id {
                scene.focus = nil
            }
            draw()
        }
        picker.onHover = { [weak self, weak picker] hovered in
            guard let self, let id = picker?.identifier?.rawValue else { return }
            if hovered { scene.hover = id } else if scene.hover == id { scene.hover = nil }
            draw()
        }
        addSubview(picker, positioned: .below, relativeTo: commands)
    }

    private func releaseActivityFilterFocus() {
        guard window?.firstResponder === captainFilter, activeDialog == nil else { return }
        focusComposer()
    }
}
