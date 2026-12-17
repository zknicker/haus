// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "HausKit",
    platforms: [.macOS(.v26)],
    products: [.library(name: "HausKit", targets: ["HausKit", "Display"])],
    targets: [.target(name: "Display"), .target(name: "HausKit", dependencies: ["Display"])]
)
