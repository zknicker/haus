extension Proof {
    /// Removing files keeps focus on the next file, then the previous one, then Reset.
    func checkAttachmentRemoval() throws {
        try open("Attachments", "Files")
        func focused(_ title: String, _ step: String) throws {
            guard scene.focused?.title == title, !scene.modal else {
                throw GalleryError.failed("Attachment \(step) left focus on \(scene.focused?.title ?? "nothing")")
            }
        }
        view.focus(try find("Remove image"))
        try key("@enter")
        try focused("Remove checklist", "removal in the middle")
        try save("Attachment removal")
        guard !scene.controls.contains(where: { $0.title == "Cove.png" || $0.title == "Remove image" }) else {
            throw GalleryError.failed("Removed file stayed in the strip")
        }
        try key("@enter")
        try focused("Remove brief", "removal of the last file")
        try key("@enter")
        guard scene.focused?.action == .reset, !scene.controls.contains(where: { $0.action == .remove }) else {
            throw GalleryError.failed("Emptying the strip did not land on Reset")
        }
    }
}
