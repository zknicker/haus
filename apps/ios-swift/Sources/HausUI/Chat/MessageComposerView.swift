import SwiftUI
import UniformTypeIdentifiers
#if os(iOS)
import UIKit
#endif

public struct MessageComposerView: View {
    @Binding var text: String
    @Bindable var interaction: ComposerInteraction
    private let placeholder: String
    let allowsAttachments: Bool
    private let mentionOptions: [MentionOptionPresentation]
    let inlineReply: MessageReplyReferencePresentation?
    private let onCancelInlineReply: () -> Void
    /// The Task this composer sends to, drawn as a chip after the plus.
    let taskChip: ComposerTaskChip?
    private let onClearTaskChip: () -> Void
    private let transitionNamespace: Namespace.ID?
    /// Stop in the send slot while the Task this composer writes to works.
    let stop: ComposerStop?
    let onSend: (String, [ComposerAttachment]) async -> Bool

    @FocusState.Binding var isTextFocused: Bool
    @AccessibilityFocusState private var isAttachmentButtonFocused: Bool
    @State private var attachmentReadyFeedback = 0
    @State var sendFeedback = 0
    @State var sendFailureFeedback = 0
    /// The pill's one-line field and its circles, scaled with Dynamic Type.
    @ScaledMetric(relativeTo: .body) var regularFieldHeightLimit: CGFloat = 24
    @ScaledMetric(relativeTo: .body) var controlDiameter: CGFloat = 36
    @ScaledMetric(relativeTo: .subheadline) var denseFieldHeightLimit: CGFloat = 20
    @ScaledMetric(relativeTo: .subheadline) var denseControlHeight = HausDensity.composerHeight
    @ScaledMetric(relativeTo: .subheadline) var denseControlWidth = HausDensity.composerHeight - 8
    @ScaledMetric(relativeTo: .subheadline) private var denseTextSize = HausTextRole.denseComposer.size
    @Environment(\.isDenseDetail) var isDense
    @Environment(\.composerOverhang) private var overhang
    @Environment(\.composerIsOpaque) private var isOpaqueSurface
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// True while a surface tap re-issues a focus summons, so the focus drop never reaches layout.
    @State var isReissuingFocus = false
    /// Whether the draft fits the pill's one line, always measured at the pill's field width.
    @State var draftFitsOneLine = true
    @State var surfaceWidth: CGFloat = 0
    @State var leadingWidth: CGFloat = 36
    @State var replyHeight: CGFloat = 0

    public init(
        text: Binding<String>,
        interaction: ComposerInteraction,
        placeholder: String,
        isTextFocused: FocusState<Bool>.Binding,
        allowsAttachments: Bool = true,
        mentionOptions: [MentionOptionPresentation] = [],
        inlineReply: MessageReplyReferencePresentation? = nil,
        onCancelInlineReply: @escaping () -> Void = {},
        taskChip: ComposerTaskChip? = nil,
        onClearTaskChip: @escaping () -> Void = {},
        transitionNamespace: Namespace.ID? = nil,
        stop: ComposerStop? = nil,
        onSend: @escaping (String, [ComposerAttachment]) async -> Bool
    ) {
        _text = text
        self.interaction = interaction
        self.placeholder = placeholder
        _isTextFocused = isTextFocused
        self.allowsAttachments = allowsAttachments
        self.mentionOptions = mentionOptions
        self.inlineReply = inlineReply
        self.onCancelInlineReply = onCancelInlineReply
        self.taskChip = taskChip
        self.onClearTaskChip = onClearTaskChip
        self.transitionNamespace = transitionNamespace
        self.stop = stop
        self.onSend = onSend
    }

    public var body: some View {
        // No `GlassEffectContainer`: the composer has one glass shape, so there is nothing to merge.
        MessageComposerStack(
            text: $text,
            mentionOptions: mentionOptions,
            surface: { composerSurface }
        )
            .padding(.horizontal, metrics.sideMargin)
            .padding(.top, 4)
            .padding(.bottom, isExpanded || isTextFocused ? 8 : 0)
            // No opaque band: the transcript passes under the glass, giving it something to refract.
            .animation(morph, value: isExpanded)
            .animation(morph, value: text)
            .animation(morph, value: interaction.attachments.count)
            .animation(morph, value: taskChip)
            .animation(morph, value: inlineReply)
            .sensoryFeedback(.success, trigger: attachmentReadyFeedback)
            .sensoryFeedback(.impact(weight: .light), trigger: sendFeedback)
            .sensoryFeedback(.error, trigger: sendFailureFeedback)
            // Text focus belongs to the portal freeze; this view only moves VoiceOver's cursor back
            // to the plus button when no keyboard is coming back to claim it.
            .onChange(of: interaction.overlay) { _, overlay in
                guard overlay == nil else {
                    isAttachmentButtonFocused = false
                    return
                }
                Task { @MainActor in
                    await Task.yield()
                    isAttachmentButtonFocused = !isTextFocused
                }
            }
            .onChange(of: isTextFocused, initial: true) { _, focused in
                overhang?.isTyping = focused
            }
            .onChange(of: interaction.attachmentReadySequence) { _, _ in
                let addedCount = interaction.lastReadyAttachmentCount
                guard addedCount > 0 else { return }
                attachmentReadyFeedback += 1
                announceAccessibility(
                    addedCount == 1 ? "Attachment ready" : "\(addedCount) attachments ready"
                )
            }
            .fileImporter(
                isPresented: $interaction.isFileImporterPresented,
                allowedContentTypes: [.data],
                allowsMultipleSelection: true
            ) { result in
                switch result {
                case .success(let urls):
                    interaction.stageImportedFiles(urls)
                    isTextFocused = true
                case .failure(let error): interaction.errorMessage = error.localizedDescription
                }
            }
            // A file that could not be staged is a native alert, not a caption over the transcript.
            .composerAttachmentAlert(message: $interaction.errorMessage)
            // The interaction outlives this view, so leaving takes only the presentation state.
            // Skipped while the file importer, which dismissed this view, owns the screen.
            .onDisappear {
                guard !interaction.isFileImporterPresented else { return }
                interaction.resetPresentation()
            }
    }

    private var composerSurface: some View {
        surfaceBody
            .contentShape(.rect(cornerRadius: surfaceCornerRadius))
            // Taps on the text go to the field natively; this catches the surface around it.
            .onTapGesture {
                guard isTextFocused else {
                    isTextFocused = true
                    return
                }
                // Already focused: either the keyboard is up and the tap has nothing to do, or a
                // prior programmatic focus never reached UIKit's responder chain. Cycling re-issues
                // the summons; `isReissuingFocus` holds the expanded layout through the flip.
                isReissuingFocus = true
                isTextFocused = false
                Task { @MainActor in
                    await Task.yield()
                    isTextFocused = true
                    isReissuingFocus = false
                }
            }
            .background {
                GeometryReader { geometry in
                    Color.clear
                        .onAppear { reportSurfaceFrame(geometry) }
                        .onChange(of: geometry.frame(in: .global)) { _, _ in
                            reportSurfaceFrame(geometry)
                        }
                }
            }
            .floatsCardGrowth(restingHeight: restingHeight)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
                overhang?.height = ComposerFloat.overhang(cardHeight: height, restingHeight: restingHeight)
            }
    }

    private var surfaceBody: some View {
        composerContents
            .padding(.horizontal, metrics.horizontalInset)
            .padding(.top, isExpanded ? metrics.expandedTextTopInset : metrics.verticalInset)
            .padding(.bottom, metrics.verticalInset)
            .clipShape(.rect(cornerRadius: surfaceCornerRadius))
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { surfaceWidth = $0 }
            .composerSurface(
                cornerRadius: surfaceCornerRadius,
                isFlat: metrics.isFlat || isOpaqueSurface,
                opacity: isOpaqueSurface ? 1 : HausDensity.composerOpacity
            )
    }

    private var showsAttachmentStrip: Bool {
        !interaction.attachments.isEmpty || interaction.isPreparingAttachment
    }

    /// Reported in `.global` — window coordinates — because the portal is drawn in a window of its
    /// own above the keyboard. The app is portrait-only and full-screen, so both windows span the
    /// same display and the two spaces are numerically identical.
    private func reportSurfaceFrame(_ geometry: GeometryProxy) {
        interaction.composerSurfaceFrame = geometry.frame(in: .global)
    }

    private var composerContents: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let inlineReply {
                InlineReplyComposerReference(reference: inlineReply, onCancel: onCancelInlineReply)
                    .padding(.horizontal, metrics.fieldInset)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { replyHeight = $0 }
                    .transition(.opacity)
            }
            if showsAttachmentStrip {
                ComposerAttachmentStrip(
                    interaction: interaction,
                    runsFlight: transitionNamespace != nil
                ) { attachment in
                    announceAccessibility("Removed \(attachment.filename)")
                    interaction.remove(attachment)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }

            ComposerControlLayout(
                expansion: isExpanded ? 1 : 0,
                compactFieldHeightLimit: compactFieldHeightLimit,
                compactMinimumHeight: controlHeight,
                geometry: metrics
            ) {
                ComposerLeadingControls(
                    canAttach: canAttach,
                    chip: taskChip,
                    attachmentFocus: $isAttachmentButtonFocused,
                    onAttach: toggleSourceMenu,
                    onClearChip: onClearTaskChip
                )
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { leadingWidth = $0 }
                messageField
                sendControl
            }
        }
    }

    /// Send, or Stop while the Task works and the draft is empty.
    @ViewBuilder
    private var sendControl: some View {
        switch ComposerSendAction(hasPayload: canSend, stop: stop) {
        case .send:
            ComposerCircleButton(icon: .send, style: .send(canSend: canSend), label: "Send message", action: submit)
                .composerSendPresence(canSend)
        case .stop, .stopping:
            ComposerStopButton(isStopping: stop?.isStopping == true) { stop?.onStop() }
                .transition(.opacity)
        }
    }

    private var messageField: some View {
        ZStack(alignment: .topLeading) {
            if text.isEmpty {
                Text(placeholder)
                    .font(isDense ? HausFont.font(size: denseTextSize) : nil)
                    .foregroundStyle(isDense ? HausTone.faintInk.color : HausTone.mutedInk.color)
                    .lineLimit(1)
                    .frame(maxWidth: isExpanded ? nil : compactFieldWidth, alignment: .leading)
                    .allowsHitTesting(false)
            }

            ComposerMessageInput(
                text: $text,
                options: mentionOptions,
                label: placeholder,
                lineFitWidth: compactFieldWidth,
                fitsOneLine: $draftFitsOneLine
            )
            .focused($isTextFocused)
            .opacity(collapsesDraft ? 0 : 1)
            if collapsesDraft {
                ComposerCollapsedDraft(text: text, options: mentionOptions)
                    .font(isDense ? HausFont.font(size: denseTextSize) : nil)
                    .frame(width: compactFieldWidth, alignment: .leading)
            }
        }
        // The field is card-wide in both shapes (`ComposerControlLayout`); the pill masks it.
        .mask(alignment: .topLeading) {
            Rectangle().frame(
                width: isExpanded ? nil : compactFieldWidth,
                height: isExpanded ? 2000 : compactFieldHeightLimit
            )
        }
    }

    private var morph: Animation? {
        ComposerSurfaceMetrics.morph(reduceMotion: reduceMotion)
    }

    private func toggleSourceMenu() {
        let opens = interaction.overlay == nil
        withAnimation(opens ? ComposerPortalMotion.open : ComposerPortalMotion.close) {
            interaction.overlay = opens ? .sources : nil
        }
    }
}
