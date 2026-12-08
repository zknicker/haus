import HausAppModel
import HausModels
import HausUI
import os
import SwiftUI

/// The root: six tabs after the desktop rail, each with its own `NavigationStack` bound to the
/// router, and the router's one sheet. With stock chrome the system draws the
/// tab bar, in the trailing rail wherever bars are vertical. With custom
/// chrome the system tab bar stays hidden; the Capy-sized bottom chrome floats
/// over the tabs instead, and each tab's content clears it through the bottom
/// safe area.
extension AuthenticatedHausView {
    /// Erased so `loadedContent`'s modifiers never stack on the tab shell's
    /// own type (see `adaptiveStack`).
    var tabShell: AnyView {
        AnyView(tabView)
    }

    private var tabView: some View {
        TabView(selection: $router.selectedTab) {
            Tab("Home", systemImage: "house", value: HausTab.home) {
                adaptiveStack(.home) { homeRoot }.toolbarVisibility(tabBarVisibility, for: .tabBar)
            }
            Tab("Inbox", systemImage: "tray", value: HausTab.inbox) {
                adaptiveStack(.inbox) { inboxRoot }.toolbarVisibility(tabBarVisibility, for: .tabBar)
            }
            .badge(inboxBadge)
            Tab("Tasks", systemImage: "checklist", value: HausTab.tasks) {
                adaptiveStack(.tasks) { tasksRoot }.toolbarVisibility(tabBarVisibility, for: .tabBar)
            }
            Tab("Drive", systemImage: "folder", value: HausTab.drive) {
                adaptiveStack(.drive) { driveRoot }.toolbarVisibility(tabBarVisibility, for: .tabBar)
            }
            Tab("Activity", systemImage: "bolt", value: HausTab.activity) {
                adaptiveStack(.activity) { activityRoot }.toolbarVisibility(tabBarVisibility, for: .tabBar)
            }
            Tab("Search", systemImage: "magnifyingglass", value: HausTab.search, role: .search) {
                adaptiveStack(.search) { searchRoot }.toolbarVisibility(tabBarVisibility, for: .tabBar)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if showsBottomChrome {
                Color.clear.frame(height: max(bottomChromeClearance - deviceBottomInset, 0))
            }
        }
        .overlay(alignment: .bottom) {
            ZStack(alignment: .bottom) {
                if showsBottomChrome {
                    HausBottomChrome(
                        selection: $router.selectedTab,
                        items: tabBarItems,
                        isCollapsed: router.isChromeCollapsed && router.showsAskAnything,
                        onExpand: { router.unfoldChrome() },
                        onAsk: router.showsAskAnything ? { router.present(.askAnything) } : nil
                    )
                    .padding(.bottom, Self.bottomChromeInset - deviceBottomInset)
                    .transition(.offset(y: 24).combined(with: .opacity))
                }
            }
            .animation(.smooth(duration: 0.3), value: router.showsTabBar)
            .ignoresSafeArea(.keyboard)
        }
        .background {
            GeometryReader { proxy in
                Color.clear.onChange(of: proxy.safeAreaInsets.bottom, initial: true) { deviceBottomInset = $1 }
            }
            .ignoresSafeArea(.keyboard)
        }
        .environment(\.poseCarry, poseCarry)
        .onRegularWidthChange { changeLayout(to: $0 ? .split : .stack) }
        .onChange(of: shellChrome) { changeChrome(to: $1) }
        .onChange(of: router.paths) { poseCarry.settle() }
        .onChange(of: router.selectedTab) { poseCarry.settle() }
        .sheet(item: sheetBinding) { routerSheet($0) }
        .environment(\.openCaptainProfile, OpenCaptainProfileAction { router.openCaptainProfile($0) })
    }

    private static let bottomChromeInset: CGFloat = 22
    private static let foldLogger = Logger(subsystem: "chat.haus.ios", category: "pose")

    /// Folding or unfolding moves every tab between its stack and its split,
    /// which mounts its screens afresh, so what they hold is carried first.
    private func changeLayout(to layout: TabLayout) {
        guard router.layout != layout else { return }
        poseCarry.carry()
        router.layout = layout
    }

    /// Folding the Duo shrinks the width a moment before the system turns
    /// its bars vertical, so the stacks the fold builds first mount under
    /// custom chrome. A pushed Chat hides its navigation bar there, and the
    /// system never draws it back when the chrome turns stock: the outer
    /// display lost Back. Each chrome builds the stacks afresh, carrying
    /// what their screens hold.
    private func changeChrome(to chrome: ShellChrome) {
        guard mountedChrome != chrome else { return }
        poseCarry.carry()
        mountedChrome = chrome
    }

    private var showsBottomChrome: Bool {
        shellChrome == .custom && router.showsTabBar
    }

    private var tabBarVisibility: Visibility {
        shellChrome.tabBar(showsTabBar: router.showsTabBar)
    }

    /// Height from the screen's bottom edge to the top of the chrome.
    private var bottomChromeClearance: CGFloat {
        let ask = router.showsAskAnything
            ? HausBottomChrome<HausTab>.accessoryHeight + HausBottomChrome<HausTab>.gap
            : 0
        return Self.bottomChromeInset + HausBottomChrome<HausTab>.barHeight + ask
    }

    /// The open Decisions waiting on the person, as the Inbox tab's badge;
    /// zero, before the first read too, hides it.
    private var inboxBadge: Int {
        store.decisions.open?.count ?? 0
    }

    private var tabBarItems: [HausTabBarItem<HausTab>] {
        [
            HausTabBarItem(.home, label: "Home", systemImage: "house"),
            HausTabBarItem(.inbox, label: "Inbox", systemImage: "tray", badge: inboxBadge),
            HausTabBarItem(.tasks, label: "Tasks", systemImage: "checklist"),
            HausTabBarItem(.drive, label: "Drive", systemImage: "folder"),
            HausTabBarItem(.activity, label: "Activity", systemImage: "bolt"),
            HausTabBarItem(.search, label: "Search", systemImage: "magnifyingglass"),
        ]
    }

    /// The stack redraws from the router's path whenever the router refuses
    /// one of its writes (`stackRevision`), and is built afresh for each
    /// chrome (`mountedChrome`).
    func stack<Root: View>(_ tab: HausTab, @ViewBuilder root: () -> Root) -> some View {
        let _ = router.stackRevision
        return NavigationStack(path: pathBinding(tab)) {
            root()
                .foldsBottomChrome(tab, router: router)
                .background(StackPopSettler(isSettling: router.settlingStack == tab) {
                    withAnimation(.smooth(duration: 0.25)) { router.settleStack(tab) }
                })
                .navigationDestination(for: HausRoute.self) { route in
                    routeDestination(route).onAppear { stackRouteAppeared(route, tab: tab) }
                }
        }
        .id(mountedChrome)
    }

    func stackRouteAppeared(_ route: HausRoute, tab: HausTab) {
        if router.path(tab).last == route { router.stackAppeared(tab) }
    }

    /// `routes` as a `NavigationStack` holds them: settings screens as
    /// themselves, everything else as routes. Only back and interactive pop
    /// write it, so a write keeps a prefix.
    func navigationPath(
        _ routes: @escaping () -> [HausRoute],
        write: @escaping ([HausRoute]) -> Void
    ) -> Binding<NavigationPath> {
        Binding(
            get: {
                routes().reduce(into: NavigationPath()) { navigation, route in
                    if case .settings(let settings) = route { navigation.append(settings) } else { navigation.append(route) }
                }
            },
            set: { write(Array(routes().prefix($0.count))) }
        )
    }

    private func pathBinding(_ tab: HausTab) -> Binding<[HausRoute]> {
        Binding(
            get: { router.path(tab) },
            set: { path in
                if !router.setStackPath(path, for: tab), router.layout == .stack {
                    Self.foldLogger.fault("\(tab.rawValue, privacy: .public) stack tried to drop routes before its top appeared; kept")
                }
            }
        )
    }

    private var sheetBinding: Binding<HausSheet?> {
        Binding(get: { router.sheet }, set: { if $0 == nil { router.dismissSheet() } })
    }
}

extension View {
    /// Folds the shell's bottom chrome as this tab root's list scrolls (the
    /// list opts in with `reportsChromeScroll()`). Pushed screens sit outside
    /// the root's environment and never fold it.
    func foldsBottomChrome(_ tab: HausTab, router: HausRouter) -> some View {
        environment(\.chromeScroll) { old, new in
            router.scrollRoot(tab, from: chromeDistance(old), to: chromeDistance(new))
        }
    }

}

private func chromeDistance(_ metrics: ChromeScrollMetrics) -> Double {
    BottomChromeScroll.distance(
        offset: metrics.offset,
        topInset: metrics.topInset,
        bottomInset: metrics.bottomInset,
        content: metrics.content,
        container: metrics.container
    )
}
