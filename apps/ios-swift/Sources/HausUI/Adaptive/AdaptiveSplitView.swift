import HausModels
import SwiftUI

/// Mail's pattern for regular width (specs/ios-app.md, iPhone Duo): a
/// narrower list column leads and a wider content column trails. The list
/// column is the full list, the tab's 76 pt rail, or hidden (`ListColumn`).
/// The system's column holds the full list at one fixed width, so the system
/// never resizes it, and it never draws narrower than about 280 pt, so the
/// rail leads the whole split, whose column is hidden meanwhile. Outside the
/// split, the rail stays clear of the detail column's bars. A drag on the
/// edge moves between the states (`ListColumnHandle`, `ListColumnDrag`).
/// Beside a Task the column steps aside to the rail until the Task closes
/// (`TaskModeColumn`). Half open like a book with no Task, the full list
/// reaches the fold.
public struct AdaptiveSplitView<ListPane: View, RailPane: View, ContentPane: View>: View {
    @Binding private var column: ListColumn
    private let besideTask: Bool
    private let hasRail: Bool
    private let list: ListPane
    private let rail: RailPane
    private let content: ContentPane

    @State private var taskMode = TaskModeColumn()
    @State private var folded: CGFloat?
    @State private var drag: ListColumnDrag?
    @State private var splitMinX: CGFloat = 0
    @State private var listEdge: CGFloat?
    @State private var sync = SplitColumnSync()
    @State private var besideActiveFold = false
    @Environment(\.displayScale) private var displayScale
    @Environment(\.poseCarry) private var poseCarry

    public init(
        column: Binding<ListColumn>,
        besideTask: Bool = false,
        @ViewBuilder list: () -> ListPane,
        @ViewBuilder rail: () -> RailPane,
        @ViewBuilder content: () -> ContentPane
    ) {
        _column = column
        self.besideTask = besideTask
        hasRail = true
        self.list = list()
        self.rail = rail()
        self.content = content()
    }

    public var body: some View {
        FoldReader { size, fold in
            HStack(spacing: 0) {
                if shown == .rail {
                    rail
                        .environment(\.revealListColumn) { choose(.full) }
                        .overlay(alignment: .trailing) { columnHairline }
                        .transition(.opacity)
                }
                split
            }
            .background(HausPlatformColor.canvas.ignoresSafeArea())
            .overlay(alignment: .topLeading) {
                if showsHandle {
                    handle(size: size, fold: fold)
                }
            }
            .onChange(of: ListColumnLayout.foldedWidth(fold: fold, width: size.width, besideTask: besideTask), initial: true) {
                folded = $1
            }
            .onChange(of: ListColumnLayout.pinsTaskModeAside(fold: fold, width: size.width, besideTask: besideTask), initial: true) {
                besideActiveFold = $1
            }
        }
        .onGeometryChange(for: CGFloat.self, of: { $0.frame(in: .global).minX }) { splitMinX = $0 }
        .sensoryFeedback(.selection, trigger: drag?.live) { old, new in old != nil && new != nil }
        .animation(.smooth(duration: 0.3), value: besideTask)
        .animation(.smooth(duration: 0.3), value: besideActiveFold)
        .animation(.smooth(duration: 0.3), value: folded)
        .onChange(of: besideTask) { _, isOpen in
            if !isOpen { taskMode.taskClosed() }
        }
        .onChange(of: shown) { sync.shownChanged() }
    }

    /// Half open, the full list reaches the fold (`ListColumnLayout.foldedWidth`)
    /// and keeps its rows clear of it; the edge stays put until the Duo opens.
    /// Haus alone moves the column, so the system's sidebar button is gone and
    /// a hidden column's detail shows Haus's own Show list (`\.revealListColumn`).
    /// While a drag swaps the column, the split changes without animation, so
    /// the system never slides the list off its leading edge.
    private var split: some View {
        let dragging = drag != nil
        return NavigationSplitView(columnVisibility: visibility) {
            list
                .padding(.trailing, folded == nil ? 0 : Fold.clearance)
                .frame(maxWidth: .infinity)
                .background(HausPlatformColor.canvas.ignoresSafeArea())
                .overlay(alignment: .trailing) { columnHairline }
                .environment(\.isListColumn, true)
                .toolbar(removing: .sidebarToggle)
                .onGeometryChange(for: CGFloat.self, of: { $0.frame(in: .global).maxX }) { maxX in
                    let width = maxX - splitMinX
                    if width >= ListColumnLayout.railSnapWidth { listEdge = width }
                }
                .onAppear { if shown != .full, drag == nil { resync(from: shown) } }
                .navigationSplitViewColumnWidth(folded ?? ListColumnLayout.fullWidth)
        } detail: {
            content
                .frame(maxWidth: .infinity)
                .background(HausPlatformColor.canvas.ignoresSafeArea())
                .environment(\.revealListColumn, shown == .hidden ? { choose(.full) } : nil)
                .environment(\.listColumnIsFull, shown == .full)
        }
        .navigationSplitViewStyle(.balanced)
        .toolbar(removing: .sidebarToggle)
        .transaction { transaction in
            guard dragging else { return }
            transaction.animation = nil
            transaction.disablesAnimations = true
        }
        .id(sync.epoch)
    }

    /// The 0.5 pt rule between the list column's tint and the detail's
    /// canvas, full height.
    private var columnHairline: some View {
        Rectangle()
            .fill(HausPlatformColor.separator)
            .frame(width: 1 / displayScale)
            .ignoresSafeArea()
    }

    private func handle(size: CGSize, fold: Fold?) -> some View {
        ListColumnHandle(
            anchor: drag?.startEdge ?? edge,
            edge: edge,
            size: size,
            fold: fold,
            hasRail: hasRail,
            onMove: moved,
            onRelease: released,
            onSettle: { drag = nil },
            onChoose: choose
        )
    }

    private var showsHandle: Bool {
        folded == nil
    }

    private var resting: ListColumn {
        folded != nil ? .full : taskMode.shown(column, besideTask: besideTask, hasRail: hasRail, besideActiveFold: besideActiveFold)
    }

    private var shown: ListColumn {
        drag?.live ?? resting
    }

    private var edge: CGFloat {
        ListColumnLayout.edge(of: shown, fullWidth: listEdge ?? ListColumnLayout.fullWidth)
    }

    /// The column takes each state the moment the edge crosses into it, and
    /// the rail fades in or out over it.
    private func moved(to finger: CGFloat) {
        var next = drag ?? ListColumnDrag(from: shown, startEdge: edge)
        next.move(to: finger, hasRail: hasRail)
        guard next != drag else { return }
        if let drag, drag.live != next.live {
            withAnimation(.easeOut(duration: 0.18)) { self.drag = next }
        } else {
            drag = next
        }
    }

    /// Letting go keeps the state the drag shows. It is already drawn, so
    /// keeping it moves nothing.
    private func released(at finger: CGFloat) {
        guard var next = drag else { return }
        next.move(to: finger, hasRail: hasRail)
        let before = resting
        drag = nil
        if next.live != before { choose(next.live) }
    }

    private func choose(_ next: ListColumn) {
        var mode = taskMode
        if let kept = mode.choose(next, besideTask: besideTask) {
            column = kept
            return
        }
        withAnimation(.smooth(duration: 0.3)) { taskMode = mode }
    }

    /// The system writes the column's visibility on its own, as when the Duo
    /// turns to portrait and it hides the list. That write never reaches the
    /// stored `ListColumn`; the split remounts from the column Haus shows
    /// (`SplitColumnSync`), so the column stays where the reader put it. The
    /// list appearing while Haus shows the rail or nothing is the same drift.
    private var visibility: Binding<NavigationSplitViewVisibility> {
        Binding(
            get: { shown.visibility },
            set: { if $0 != shown.visibility { resync(from: shown) } }
        )
    }

    /// A remount mounts the detail's screens afresh, so what they hold is
    /// carried first, as across a fold (`PoseCarry`).
    private func resync(from shown: ListColumn) {
        var next = sync
        next.drifted(from: shown)
        guard next != sync else { return }
        poseCarry?.carryMounted()
        sync = next
    }
}

extension AdaptiveSplitView where RailPane == EmptyView {
    /// A split with no rail: its list column is full or hidden.
    public init(
        column: Binding<ListColumn>,
        besideTask: Bool = false,
        @ViewBuilder list: () -> ListPane,
        @ViewBuilder content: () -> ContentPane
    ) {
        _column = column
        self.besideTask = besideTask
        hasRail = false
        self.list = list()
        rail = EmptyView()
        self.content = content()
    }
}
