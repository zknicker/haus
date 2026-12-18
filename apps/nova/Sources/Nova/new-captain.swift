import AppKit
import HausModels
import NovaClient

extension Surface {
    var newCaptainPanel: NewCaptainPanel? { subviews.lazy.compactMap { $0 as? NewCaptainPanel }.first }

    @objc func openNewCaptain(_ sender: NSMenuItem) {
        presentNewCaptain(returning: sender.representedObject as? NSView)
    }

    func presentNewCaptain(returning origin: NSView?) {
        guard activeDialog == nil, commands.isHidden, viewer.isHidden, !actions.modal,
            let draft = client.newCaptain()
        else { return }
        closeModelPicker(animated: false)
        let panel = NewCaptainPanel(draft)
        panel.onClose = { [weak self, weak panel] agent in
            guard let self, let panel else { return }
            panel.draft.cancel()
            panel.draft.changed = {}
            panel.dismiss()
            guard let agent else { return }
            client.openCaptain(agent)
            showCaptainProfile(agentID: agent.id)
        }
        refresh()
        panel.present(in: self, focus: panel.nameField, returning: origin)
    }
}
