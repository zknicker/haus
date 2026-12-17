import AppKit

extension Proof {
    func checkColorEditing() throws {
        let originalTheme = scene.light
        defer { if scene.light != originalTheme { scene.send(.theme) } }
        for theme in ["dark", "light"] {
            if (scene.light == 0) != (theme == "dark") { try press("Change theme") }
            try open("Color picker")
            try checkColorPresets(theme)
            try checkColorPopover(theme)
        }
        print("Color presets, picker keyboard and accessibility, hex commit, and focus return passed")
    }

    private func checkColorPresets(_ theme: String) throws {
        let trigger = try find("Choose color")
        let red = try find("Red")
        let orange = try find("Orange")
        let sky = try find("Sky")
        view.focus(trigger)
        try key("@tab")
        guard scene.focused?.id == red.id, scene.colorPresets.allSatisfy({ $0.selected == 0 }) else {
            throw GalleryError.failed("The first preset gets focus when the current color is custom")
        }
        let previous = scene.state.colorHex
        try key("@down")
        guard scene.focused?.id == sky.id, scene.state.colorHex == previous else {
            throw GalleryError.failed("Down should move to the next row without selecting")
        }
        try key("@up")
        try key("@right")
        guard scene.focused?.id == orange.id, scene.state.colorHex == previous else {
            throw GalleryError.failed("Arrow keys should move focus without applying a color")
        }
        try key("@space")
        guard scene.focused?.id == orange.id, scene.state.colorHex == "#EA580C",
            let group = view.accessibilityChildren()?.compactMap({ $0 as? NSAccessibilityElement })
                .first(where: { $0.accessibilityLabel() == "Color presets" }),
            group.accessibilityRole() == .radioGroup,
            let children = group.accessibilityChildren() as? [NSAccessibilityElement],
            children.count == 14,
            children.filter({ $0.isAccessibilitySelected() }).map({ $0.accessibilityLabel() }) == ["Orange"]
        else { throw GalleryError.failed("Preset commit and accessible selection") }
        try save("Color presets " + theme)
        try key("@left")
        try key("@tab")
        guard scene.focused?.title == "Copy", scene.state.colorHex == "#EA580C" else {
            throw GalleryError.failed("Tab should leave the preset grid without committing the focused option")
        }
        try key("@back")
        guard scene.focused?.id == orange.id, let redAX = view.elements[red.id],
            redAX.accessibilityPerformPress(), scene.state.colorHex == "#EF4444",
            redAX.isAccessibilitySelected()
        else { throw GalleryError.failed("Tab reentry and accessibility selection") }
        try click(sky)
        guard scene.focused?.id == sky.id, scene.state.colorHex == "#0284C7" else {
            throw GalleryError.failed("Pointer selection and focus")
        }
    }

    private func checkColorPopover(_ theme: String) throws {
        let trigger = try find("Choose color")
        try click(trigger)
        let hue = try find("Hue")
        let area = try find("Saturation and brightness")
        guard scene.modal, scene.focused?.id == area.id else { throw GalleryError.failed("Picker opening focus") }
        try drag(hue, to: CGPoint(x: hue.bounds.minX + hue.bounds.width / 12, y: hue.bounds.midY))
        try drag(area, to: CGPoint(x: area.bounds.maxX, y: area.bounds.minY))
        let editor = view.field.editor
        guard editor.string == "#FF8000", let areaAX = view.elements[area.id],
            areaAX.accessibilityValueDescription() == "100% saturation, 100% brightness",
            areaAX.accessibilityCustomActions()?.last?.handler?() == true,
            scene.state.color.brightness < 1
        else { throw GalleryError.failed("Color drag and brightness accessibility action") }
        try key("@up")
        try key("@left")
        guard scene.focused?.id == area.id, editor.string != "#FF8000",
            areaAX.accessibilityValueDescription() == "99% saturation, 100% brightness"
        else { throw GalleryError.failed("Both area channels should adjust with one keyboard focus stop") }
        try key("@tab")
        try key("@end")
        guard scene.focused?.id == hue.id, try find("Hue").value == 360,
            let hueAX = view.elements[hue.id], hueAX.accessibilityPerformDecrement(),
            try find("Hue").value == 359
        else { throw GalleryError.failed("Hue stays focused and supports keyboard and accessibility adjustments") }
        try key("@tab")
        let previous = scene.state.colorHex
        editor.selectAll(nil)
        try insert("568", editor: editor)
        guard editor.string == "568", scene.state.colorHex == previous else {
            throw GalleryError.failed("Typing a hex draft must preserve the committed color")
        }
        try enter(editor)
        guard scene.modal, view.window?.firstResponder === editor,
            editor.string == "#556688", scene.state.colorHex == "#556688"
        else { throw GalleryError.failed("Enter normalizes hex without closing the picker") }
        try key("@up")
        guard editor.string == "#556689" else { throw GalleryError.failed("Hex keyboard increment") }
        try key("@down")
        editor.selectAll(nil)
        try insert("#zz", editor: editor)
        guard editor.string == "#556688" else { throw GalleryError.failed("Non-hex input was accepted") }
        editor.selectAll(nil)
        try insert("12", editor: editor)
        try enter(editor)
        guard scene.modal, editor.string == "#556688", scene.state.colorHex == "#556688" else {
            throw GalleryError.failed("Incomplete hex should restore the last committed value")
        }
        editor.selectAll(nil)
        try insert("123AbC", editor: editor)
        try key("@back")
        guard scene.focused?.id == hue.id, scene.state.colorHex == "#123ABC" else {
            throw GalleryError.failed("Leaving the field commits valid hex")
        }
        try save("Color editing " + theme)
        try key("@tab")
        guard view.window?.firstResponder === editor else { throw GalleryError.failed("Hex escape input focus") }
        try key("@escape")
        guard !scene.modal, scene.focused?.id == trigger.id else { throw GalleryError.failed("Escape focus return") }
        try press("Copy")
        guard view.clipboard.string(forType: .string) == "#123ABC" else { throw GalleryError.failed("Copy hex") }
    }
}
