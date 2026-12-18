import AppKit

extension Surface {
    /// Rows scroll under a stationary pointer without a mouse event, so AppKit never
    /// reports the enter or exit. Re-resolve hover from the pointer so the shade tween
    /// follows the row it now covers. Overlays that own the pointer keep their own hover.
    func syncHoverToPointer() {
        guard let window, window.isKeyWindow, commands.isHidden, viewer.isHidden, !actions.modal,
            modelList == nil, scene.pressed == nil
        else { return }
        let point = convert(window.mouseLocationOutsideOfEventStream, from: nil)
        let target = bounds.contains(point)
            ? buttons.last { $0.isEnabled && !$0.isHidden && $0.frame.contains(point) } : nil
        let id = target?.identifier?.rawValue
        guard id != scene.hover else { return }
        scene.hover = id
        draw()
    }
}
