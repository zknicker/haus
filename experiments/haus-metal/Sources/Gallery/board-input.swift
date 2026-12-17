import AppKit

extension Command {
    var isBoardDragSource: Bool { action == .boardCard || action == .boardHandle }
}

extension Scene {
    var boardDragging: Bool { state.board.lifted >= 0 }

    var boardHandle: Command? {
        controls.first { $0.action == .boardHandle && $0.value == state.board.lifted }
    }

    func boardLane(at point: CGPoint) -> Command? {
        controls.first { $0.action == .boardLane && $0.bounds.contains(point) }
    }

    func boardAccessibilityAllows(_ item: Command) -> Bool {
        !boardDragging || item.type == .target && (
            item.action == .boardLane || item.action == .boardCancel
                || (item.action == .boardHandle && item.value == state.board.lifted)
        )
    }
}

extension GalleryView {
    func beginBoardMove(_ source: Command, selectsDestination: Bool) {
        guard !scene.boardDragging else { return }
        scene.pressed = nil
        scene.send(.boardLift, source.value)
        guard let handle = scene.boardHandle else { return }
        announce("\(handle.title). Tab chooses a status, Return drops, and Escape cancels.")
        if selectsDestination {
            let lanes = scene.controls.filter { $0.action == .boardLane }
            if let first = lanes.first(where: { $0.bounds.minX > handle.bounds.minX }) ?? lanes.first {
                focusBoardLane(first)
                return
            }
        }
        focus(handle, presentsTooltip: false)
    }

    func previewBoardLane(_ lane: Command?) {
        let destination = lane?.value ?? -1
        if scene.state.board.destination != destination { scene.send(.boardPreview, destination) }
    }

    func focusBoardLane(_ lane: Command) {
        previewBoardLane(lane)
        focus(lane, presentsTooltip: false)
    }

    func finishBoardMove(to lane: Command?) {
        guard let handle = scene.boardHandle else { return }
        clearBoardCapture()
        let issue = handle.title.dropFirst("Move ".count)
        if let lane {
            scene.send(.boardLane, lane.value)
            announce("Moved \(issue) to \(lane.title.dropFirst("Drop in ".count)).")
        } else {
            scene.send(.boardCancel)
            announce("Canceled moving \(issue).")
        }
        focus(scene.controls.first { $0.id == handle.id }, presentsTooltip: false)
    }

    func handleBoardKey(_ event: NSEvent) -> Bool {
        guard scene.boardDragging else { return false }
        switch event.keyCode {
        case 53:
            finishBoardMove(to: nil)
        case 36, 76:
            guard !event.isARepeat else { return true }
            let lane = scene.focused
            finishBoardMove(to: lane?.action == .boardLane ? lane : nil)
        case 48:
            let lanes = scene.controls.filter { $0.action == .boardLane }
            guard !lanes.isEmpty else { return true }
            let backward = event.modifierFlags.contains(.shift)
            let from = lanes.firstIndex { $0.id == scene.focus } ?? (backward ? 0 : -1)
            let to = (from + (backward ? -1 : 1) + lanes.count) % lanes.count
            focusBoardLane(lanes[to])
        default: break
        }
        return true
    }
}
