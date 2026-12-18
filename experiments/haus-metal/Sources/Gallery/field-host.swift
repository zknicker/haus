import AppKit

extension GalleryView {
    func installFields() {
        addSubview(finder)
        addSubview(field)
        addSubview(formNote)
        datePicker.datePickerStyle = .textFieldAndStepper
        datePicker.datePickerElements = .yearMonthDay
        datePicker.target = self
        datePicker.action = #selector(didPickDate)
        datePicker.isHidden = true
        addSubview(datePicker)
        registerForDraggedTypes([.fileURL])
    }

    func alignFields() {
        let palette = Palette(scene)
        let name: NSAppearance.Name = scene.light == 0 ? .darkAqua : .aqua
        if appearance?.name != name { appearance = NSAppearance(named: name) }
        if scene.items.contains(where: { $0.type == .composer }), field.editor.string == scene.draft {
            scene.fitComposer(field.messageHeight(in: scene))
        }
        if scene.fitReceipt(alignReadable(palette)) { _ = alignReadable(palette) }
        scene.projectComposer(renderer.composer, animate: motionAllowed)
        finder.align(in: self, at: scene.controls.first { $0.action == .search }, palette: palette)
        let targets = formStoryActive
            ? scene.accessibleItems.filter { ($0.type == .target || $0.type == .disabled) && $0.action == .edit }
            : scene.controls.filter { $0.action == .edit }
        field.align(in: self, at: targets.first, palette: palette)
        formNote.align(in: self, at: formStoryActive ? targets.dropFirst().first : nil, palette: palette)
        browserAddress.refresh(in: self)
        if let date = scene.controls.first(where: { $0.action == .date }) {
            datePicker.datePickerStyle = date.value == 2 ? .clockAndCalendar : .textFieldAndStepper
            datePicker.datePickerElements = date.value == 1 ? [.yearMonthDay, .hourMinute] : .yearMonthDay
            datePicker.frame = date.bounds
            datePicker.isHidden = false
            if datePicker.dateValue != scene.date { datePicker.dateValue = scene.date }
            datePicker.setAccessibilityLabel(date.title)
        } else {
            datePicker.isHidden = true
        }
    }

    @objc private func didPickDate() { scene.pickDate(datePicker.dateValue) }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        guard scene.controls.contains(where: { $0.action == .attach && $0.value != 0 }) else { return [] }
        return .copy
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        guard draggingEntered(sender) == .copy,
            let url = sender.draggingPasteboard.readObjects(
                forClasses: [NSURL.self],
                options: [.urlReadingFileURLsOnly: true])?.first as? URL
        else { return false }
        scene.attach(url.lastPathComponent)
        return true
    }
}
