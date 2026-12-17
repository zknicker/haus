import AppKit

extension Proof {
    func checkWorkBoard() throws {
        try open("Work board", "Board")
        try checkBoardIssue(in: "Backlog", counts: [1, 0, 1, 1])
        try save("Work board")
        let handle = try find("Move HAU-128")
        guard let handleAX = view.elements[handle.id] else { throw GalleryError.failed("Issue move handle AX") }

        handleAX.setAccessibilityFocused(true)
        try key("@enter")
        try key("@tab")
        guard scene.focused?.title == "Drop in In progress",
            try find("Drop in In progress").selected != 0
        else { throw GalleryError.failed("Tab did not preview the next status") }
        try assertBoardCounts([1, 0, 1, 1])
        try validateControls()
        try save("Work board keyboard preview")
        try key("@back")
        guard scene.focused?.title == "Drop in Todo" else { throw GalleryError.failed("Reverse lane traversal") }
        try key("@escape")
        try checkBoardIssue(in: "Backlog", counts: [1, 0, 1, 1])
        guard scene.focused?.id == handle.id, view.elements[handle.id] === handleAX else {
            throw GalleryError.failed("Cancel did not restore the original issue handle")
        }

        let origin = try find("HAU-128 Fix the sidebar").bounds
        let start = CGPoint(x: origin.midX, y: origin.midY)
        let todo = try workLane("Todo").bounds
        let destination = CGPoint(x: todo.midX, y: todo.midY)
        try boardPointer(.leftMouseDown, to: start)
        try boardPointer(.leftMouseDragged, to: destination)
        guard try find("Drop in Todo").selected != 0 else { throw GalleryError.failed("Pointer drop preview") }
        try assertBoardCounts([1, 0, 1, 1])
        try key("@escape")
        try boardPointer(.leftMouseDragged, to: destination)
        try boardPointer(.leftMouseUp, to: destination)
        try checkBoardIssue(in: "Backlog", counts: [1, 0, 1, 1])

        let outside = CGPoint(x: todo.midX, y: todo.minY - 17)
        try boardPointer(.leftMouseDown, to: start)
        try boardPointer(.leftMouseDragged, to: destination)
        try boardPointer(.leftMouseDragged, to: outside)
        guard scene.controls.filter({ $0.action == .boardLane }).allSatisfy({ $0.selected == 0 }) else {
            throw GalleryError.failed("Pointer left a stale destination")
        }
        try boardPointer(.leftMouseUp, to: outside)
        try checkBoardIssue(in: "Backlog", counts: [1, 0, 1, 1])

        try drag(find("HAU-128 Fix the sidebar"), to: destination)
        try checkBoardIssue(in: "Todo", counts: [0, 1, 1, 1])
        handleAX.setAccessibilityFocused(true)
        try key("@space")
        try key("@enter")
        try checkBoardIssue(in: "In progress", counts: [0, 0, 2, 1])
        guard scene.focused?.id == handle.id, handleAX.accessibilityPerformPress() else {
            throw GalleryError.failed("Issue handle lost focus or its AX press after moving")
        }
        let drop = try find("Drop in Done")
        guard let dropAX = view.elements[drop.id], dropAX.accessibilityPerformPress() else {
            throw GalleryError.failed("Issue destination AX press")
        }
        try checkBoardIssue(in: "Done", counts: [0, 0, 1, 2])
        try save("Work board dropped")

        try press("variant:List")
        guard !scene.controls.contains(where: { $0.title == "HAU-128 Fix the sidebar" }) else {
            throw GalleryError.failed("List showed a Done issue without a status filter")
        }
        try press("variant:Board")
        try checkBoardIssue(in: "Done", counts: [0, 0, 1, 2])
        let card = try find("HAU-128 Fix the sidebar")
        try click(card)
        guard scene.modal, scene.items.contains(where: { $0.type == .text && $0.title == "Keep unread badges aligned across Projects." })
        else { throw GalleryError.failed("Click did not open Issue details") }
        try key("@escape")
        guard !scene.modal, scene.focused?.id == card.id else {
            throw GalleryError.failed("Issue drawer did not restore focus")
        }
        print("Work board passed pointer and keyboard moves, cancellation, AX and Issue details")
    }

    private func workLane(_ name: String) throws -> Command {
        guard let lane = scene.items.first(where: {
            $0.type == .readout && $0.action == .boardLane && $0.title == "\(name) issues"
        }) else { throw GalleryError.failed("Missing \(name) column") }
        return lane
    }

    private func assertBoardCounts(_ counts: [Int32]) throws {
        let shown = scene.items.filter { $0.type == .readout && $0.action == .boardLane }.map(\.value)
        guard shown == counts else { throw GalleryError.failed("Wrong Work column counts \(shown)") }
    }

    private func checkBoardIssue(in name: String, counts: [Int32]) throws {
        try assertBoardCounts(counts)
        let lane = try workLane(name)
        let card = try find("HAU-128 Fix the sidebar")
        guard !scene.boardDragging, lane.bounds.contains(card.bounds),
            !scene.controls.contains(where: { $0.action == .boardLane })
        else { throw GalleryError.failed("Issue did not settle in \(name)") }
        try validateControls()
    }

    private func boardPointer(_ kind: NSEvent.EventType, to point: CGPoint) throws {
        guard let window = view.window,
            let event = NSEvent.mouseEvent(
                with: kind, location: view.convert(point, to: nil), modifierFlags: [], timestamp: 0,
                windowNumber: window.windowNumber, context: nil, eventNumber: 1, clickCount: 1, pressure: 1)
        else { throw GalleryError.failed("Board pointer event") }
        switch kind {
        case .leftMouseDown: view.mouseDown(with: event)
        case .leftMouseDragged: view.mouseDragged(with: event)
        default: view.mouseUp(with: event)
        }
    }
}
