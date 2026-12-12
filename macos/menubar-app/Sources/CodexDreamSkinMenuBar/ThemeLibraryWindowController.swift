import AppKit
import DreamSkinCore
import UniformTypeIdentifiers

@MainActor
final class ThemeLibraryWindowController: NSWindowController, NSWindowDelegate,
  NSCollectionViewDataSource, NSCollectionViewDelegate, NSSearchFieldDelegate, NSToolbarDelegate {
  enum Action {
    case apply(String)
    case importZIP
    case importZIPFile(URL)
    case chooseBackground
    case importImageFile(URL)
    case appearance
    case editInCodex
    case delete(String)
    case rename(String, String)
    case exportZIP(String)
    case exportAndSubmitToStudio(String)
    case revealInFinder(String)
    case openThemeSource(URL)
    case openThemesFolder
    case openGallery
    case openGalleryPopular
    case openGalleryRecent
    case openStudio
    case pause
    case openCodex
    case settings
    case recoverCurrentTheme
  }

  private enum ActiveView: Equatable {
    case themes
    case themeAppearance(String)
    case guide
    case settings
  }

  weak var appearanceHost: ThemeAppearanceHost?
  var onSettingsAction: ((ClientSettingsWindowController.Action) -> Void)?
  var confirmSheetPresenter: ((NSAlert, @escaping (NSApplication.ModalResponse) -> Void) -> Void)? {
    didSet { appearanceView.confirmSheetPresenter = confirmSheetPresenter }
  }

  private let onAction: (Action) -> Void
  private let artworkLoader: ThemeArtworkLoader
  private let artworkQueue = DispatchQueue(label: "cc.dreamskin.library-artwork", qos: .userInitiated)
  private let artworkImageCache = NSCache<NSString, NSImage>()
  private var artworkMetaCache: [String: (width: Int, height: Int, filename: String)] = [:]

  private let rootView = LibraryRootView()
  private let sidebar = FlippedVisualEffectView()
  private let sidebarDivider = HairlineView()
  private let contentPane = ContentPaneView()

  private let librarySectionLabel = SidebarSectionLabel()
  private let navLibrary = SidebarRowButton(symbolName: "photo.on.rectangle.angled")
  private let navCustomize = SidebarContextualRowButton()
  private let communitySectionLabel = SidebarSectionLabel()
  private let navGallery = SidebarRowButton(symbolName: "safari", trailingSymbol: "arrow.up.right")
  private let navStudio = SidebarRowButton(symbolName: "wand.and.stars", trailingSymbol: "arrow.up.right")
  private let navGuide = SidebarRowButton(symbolName: "book.pages")
  private let sessionCard = SidebarSessionCardView()
  private let sessionDot = StatusDotView()
  private let progress = NSProgressIndicator()
  private let status = NSTextField(labelWithString: "")
  private let statusThemeLabel = NSTextField(labelWithString: "")
  private let codexButton = MacPushButton()
  private let pauseButton = MacPushButton()
  private let sidebarBottomDivider = HairlineView()
  private let navSettings = SidebarRowButton(symbolName: "gearshape")
  private let sidebarVersionLabel = NSTextField(labelWithString: "")
  private let sidebarUpdateButton = NSButton(title: "", target: nil, action: nil)
  private let sidebarAppearanceButton = NSButton(title: "", target: nil, action: nil)
  private let guideView = UserGuideWorkspaceView()
  private let settingsView = InlineSettingsWorkspaceView()
  private var settingsState = ClientSettingsWindowController.State()
  private var suspendedAppearanceThemeID: String?

  private let topBarDivider = HairlineView()
  private let backButton = MacPushButton()
  private let breadcrumbSlash = NSTextField(labelWithString: "/")
  private let editorThumb = LibraryWallpaperView()
  private let libraryLabel = NSTextField(labelWithString: "")
  private let editorConnDot = StatusDotView()
  private let editorConnLabel = NSTextField(labelWithString: "")
  private let editorEditInCodexButton = MacPushButton()
  private let editorApplyButton = MacPushButton()
  private let countPill = CountPillView()
  private let searchField = NSSearchField()
  private let importButton = MacPushButton()
  private let importImageButton = MacPushButton()

  private let noticeBanner = InlineBannerView()
  private let noticeLabel = NSTextField(wrappingLabelWithString: "")
  private let noticeRecoverButton = MacPushButton()

  private let collection = InteractiveCollectionView()
  private let flow = NSCollectionViewFlowLayout()
  private let scroll = NSScrollView()

  private let noSearchResultsLabel = NSTextField(labelWithString: "")
  private let clearSearchButton = MacPushButton()

  private let selectionBar = ContentPaneView()
  private let preview = LibraryWallpaperView()
  private let previewCaption = NSTextField(labelWithString: "")
  private let previewMessage = NSTextField(wrappingLabelWithString: "")
  private let nameLabel = NSTextField(wrappingLabelWithString: "")
  private let stateDot = StatusDotView()
  private let stateLabel = NSTextField(labelWithString: "")
  private let metadataLabel = NSTextField(wrappingLabelWithString: "")
  private let sourceLinkButton = MacPushButton()
  private let dockInnerDivider = HairlineView()
  private let quickLookStripButton = ToolStripButton(symbolName: "eye")
  private let renameStripButton = ToolStripButton(symbolName: "pencil")
  private let exportStripButton = ToolStripButton(symbolName: "square.and.arrow.up")
  private let revealStripButton = ToolStripButton(symbolName: "folder")
  private let deleteStripButton = ToolStripButton(symbolName: "trash")
  private lazy var actionToolStrip = ActionToolStripView(
    leadingButtons: [quickLookStripButton, renameStripButton, exportStripButton, revealStripButton],
    trailingButton: deleteStripButton
  )
  private let appearanceButton = MacPushButton()
  private let applyButton = MacPushButton()

  private let emptyIcon = NSImageView()
  private let emptyTitle = NSTextField(labelWithString: "")
  private let emptyLabel = NSTextField(wrappingLabelWithString: "")
  private let emptyRecoverButton = MacPushButton()
  private let emptyImport = MacPushButton()
  private let emptyImage = MacPushButton()
  private let emptyOpenFolder = MacPushButton()

  private let appearanceView = PerThemeAppearanceView()
  private let dropOverlay = DropOverlayView()
  private let quickLookOverlay = QuickLookLightboxView()
  private let floatingTip = FloatingTipView()
  private var tipTimer: Timer?

  private var activeView: ActiveView = .themes
  private var themes: [SavedThemeOption] = []
  private var filteredThemes: [SavedThemeOption] = []
  private var searchQuery = ""
  private var snapshot = StatusSnapshot()
  private var busy = false
  private var chinese = false
  private var selectedID: String?
  private var quickLookThemeID: String?
  private var generation = 0
  private var updatingSelection = false
  private var previewThemeID: String?
  private var previewArtworkImage: NSImage?
  private var rawMetadata = ""
  private var shortMetadata = ""
  private var commands: [NSButton: Action] = [:]
  private var fallbackAppearanceStore: [String: ThemeAppearanceWorkspaceData] = [:]
  private var hasActiveEditingSession = false

  init(themesRoot: URL, onAction: @escaping (Action) -> Void) {
    self.onAction = onAction
    artworkLoader = ThemeArtworkLoader(themesRoot: themesRoot)
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1040, height: 700),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
    window.contentMinSize = NSSize(width: 800, height: 520)
    window.isReleasedWhenClosed = false
    window.titlebarAppearsTransparent = true
    window.titleVisibility = .hidden
    window.setAccessibilityIdentifier("theme-library.window")
    window.setFrameAutosaveName("DreamSkinThemeLibrary")
    super.init(window: window)
    window.delegate = self
    window.contentView = rootView
    buildWindow()
    update(themes: [], snapshot: StatusSnapshot(), busy: false, chinese: false)
    window.center()
  }

  required init?(coder: NSCoder) { nil }

  var isEditingAppearance: Bool {
    if case .themeAppearance = activeView { return true }
    return false
  }

  var hasUnsavedAppearanceDraft: Bool {
    (isEditingAppearance || suspendedAppearanceThemeID != nil) && appearanceView.hasUnsavedChanges
  }

  func updateSettings(_ state: ClientSettingsWindowController.State) {
    settingsState = state
    settingsView.update(state)
    refreshSidebarUtilityStrip()
  }

  func showSettingsSection() {
    if case .themeAppearance(let id) = activeView {
      suspendedAppearanceThemeID = id
    }
    dismissQuickLook()
    activeView = .settings
    settingsView.update(settingsState)
    refreshSectionVisibility()
    rootView.needsLayout = true
  }

  func showGuideSection() {
    if case .themeAppearance(let id) = activeView {
      suspendedAppearanceThemeID = id
    }
    dismissQuickLook()
    activeView = .guide
    guideView.update(chinese: chinese)
    refreshSectionVisibility()
    rootView.needsLayout = true
  }

  func leaveAppearanceForToolWindow(then proceed: @escaping () -> Void) {
    guardLeaveAppearance { [weak self] in
      self?.switchToThemesUnchecked()
      proceed()
    }
  }

  func showMyThemesSection() {
    showThemesSection()
  }

  func showDiscoverSectionFromMenu() {
    onAction(.openGallery)
  }

  func saveAppearanceFromMenu() {
    guard isEditingAppearance else { return }
    _ = appearanceView.commitSaveIfValid()
  }

  func confirmApplicationTermination(reply: @escaping (Bool) -> Void) {
    guard case .themeAppearance = activeView, appearanceView.hasUnsavedChanges else {
      reply(true)
      return
    }
    showWindow(nil)
    window?.makeKeyAndOrderFront(nil)
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: text("Save appearance changes for “\(name)” before quitting?", "退出前保存「\(name)」的外观修改？"),
      informative: text("Unsaved sliders will be lost if you quit without saving. If saving fails, Dream Skin stays open with your draft intact.",
                        "不保存退出将丢弃未保存的调整。如果保存失败，Dream Skin 会保持打开并保留你的草稿。"),
      saveButtonTitle: text("Save & Quit", "保存并退出"),
      discardButtonTitle: text("Discard & Quit", "放弃并退出"),
      then: { [weak self] in
        self?.endAppearanceSessionIfNeeded()
        reply(true)
      },
      onCancel: { reply(false) }
    )
  }

  func handleEscapeKey() {
    if !quickLookOverlay.isHidden {
      dismissQuickLook()
      return
    }
    if isEditingAppearance {
      showThemesSection()
      return
    }
    if activeView == .guide || activeView == .settings {
      if let resumedID = suspendedAppearanceThemeID {
        suspendedAppearanceThemeID = nil
        activeView = .themeAppearance(resumedID)
        refreshSectionVisibility()
        rootView.needsLayout = true
      } else {
        switchToThemesUnchecked()
      }
      return
    }
    if !searchQuery.isEmpty {
      clearSearch()
    }
  }

  @objc override func cancelOperation(_ sender: Any?) {
    handleEscapeKey()
  }

  func focusSearch() {
    guardLeaveAppearance { [weak self] in
      guard let self else { return }
      if self.activeView != .themes { self.switchToThemesUnchecked() }
      self.window?.makeFirstResponder(self.searchField)
    }
  }

  func openAppearanceForSelectedOrConfigured() {
    if let target = selected ?? themes.first(where: { $0.id == snapshot.themeID }) ?? themes.first {
      openAppearance(for: target.id)
    }
  }

  func openAppearanceInWindow(for themeID: String) {
    openAppearance(for: themeID)
  }

  func startPartPickingInCodex(for themeID: String) {
    if case .themeAppearance(let currentID) = activeView, currentID == themeID {
      appearanceView.triggerPartPicking()
      return
    }
    openAppearance(for: themeID)
    appearanceView.triggerPartPicking()
  }

  func applySelectedFromMenu() {
    applySelected()
  }

  func openEditInCodexFromMenu() {
    triggerEditInCodexAction()
  }

  func renameSelectedFromMenu() {
    renameSelectedAction()
  }

  func exportSelectedFromMenu() {
    exportSelectedAction()
  }

  func revealSelectedFromMenu() {
    revealSelectedAction()
  }

  func deleteSelectedFromMenu() {
    deleteSelected()
  }

  func openQuickLookForSelected() {
    guard activeView == .themes, let theme = selected, previewMessage.isHidden else { return }
    showQuickLook(for: theme)
  }

  private var lastVerifiedAppliedThemeID: String?

  func update(themes: [SavedThemeOption], snapshot: StatusSnapshot, busy: Bool, chinese: Bool,
              notice: String? = nil, selectID: String? = nil) {
    let appliedThemeChanged = snapshot.isReadyForAppearancePreview
      && lastVerifiedAppliedThemeID != nil && lastVerifiedAppliedThemeID != snapshot.appliedThemeID
    if snapshot.isReadyForAppearancePreview { lastVerifiedAppliedThemeID = snapshot.appliedThemeID }
    let themesChanged = self.themes != themes
    let reload = themesChanged || self.snapshot != snapshot || self.chinese != chinese
      || self.busy != (busy || snapshot.busy)
    if themesChanged {
      artworkImageCache.removeAllObjects()
      artworkMetaCache.removeAll()
    }
    self.themes = themes
    self.snapshot = snapshot
    self.busy = busy || snapshot.busy
    self.chinese = chinese
    rootView.acceptsDrops = !self.busy

    if let selectID, themes.contains(where: { $0.id == selectID }) {
      selectedID = selectID
    } else if appliedThemeChanged, activeView == .themes, snapshot.isReadyForAppearancePreview,
              themes.contains(where: { $0.id == snapshot.appliedThemeID }) {
      selectedID = snapshot.appliedThemeID
    } else if let current = selectedID, !themes.contains(where: { $0.id == current }) {
      selectedID = themes.first(where: { $0.id == snapshot.themeID })?.id ?? themes.first?.id
    } else if selectedID == nil && reload && !themes.isEmpty && !snapshot.themeID.isEmpty {
      selectedID = themes.first(where: { $0.id == snapshot.themeID })?.id ?? themes.first?.id
    }

    if case .themeAppearance(let editID) = activeView, !themes.contains(where: { $0.id == editID }) {
      endAppearanceSessionIfNeeded()
      activeView = .themes
    }

    applyFilter()
    localize()

    let explicitNotice = (notice ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    let legacyUnlistedNotice: String
    if hasUnlistedConfiguredTheme {
      let legacyName = snapshot.themeName.isEmpty ? snapshot.themeID : snapshot.themeName
      legacyUnlistedNotice = text(
        "The configured theme “\(legacyName)” is not listed in your saved library. Its local files need to be checked.",
        "当前配置的主题「\(legacyName)」未出现在已保存主题库中，需要检查本地文件。"
      )
    } else {
      legacyUnlistedNotice = ""
    }
    let noticeText = !explicitNotice.isEmpty ? explicitNotice
      : (snapshot.operation == "failed" ? snapshot.operationMessage : legacyUnlistedNotice)
    let isError = snapshot.operation == "failed" && explicitNotice.isEmpty
    noticeBanner.isError = isError
    noticeLabel.stringValue = noticeText
    noticeLabel.textColor = isError ? NativeStyle.redInk
      : (!legacyUnlistedNotice.isEmpty && explicitNotice.isEmpty ? NativeStyle.orangeInk : .secondaryLabelColor)
    noticeLabel.toolTip = noticeText
    let showNoticeRecover = hasUnlistedConfiguredTheme && activeView == .themes
    noticeRecoverButton.isHidden = !showNoticeRecover
    noticeRecoverButton.isEnabled = !self.busy
    noticeLabel.isHidden = noticeText.isEmpty && !showNoticeRecover
    noticeBanner.isHidden = noticeText.isEmpty && !showNoticeRecover
    updateStatus()

    updatingSelection = true
    if reload { generation += 1; previewThemeID = nil; collection.reloadData() }
    syncCollectionSelection(scrollToSelected: selectID != nil)
    updatingSelection = false

    refreshSectionVisibility()
    refreshDetail()
    refreshButtons()
    if case .themeAppearance(let editID) = activeView {
      reloadAppearanceView(for: editID, preserveDraft: true)
    }
    rootView.needsLayout = true
    rootView.layoutSubtreeIfNeeded()
  }

  private var selected: SavedThemeOption? { themes.first { $0.id == selectedID } }
  private var hasLegacyOnlyActiveTheme: Bool { themes.isEmpty && !snapshot.themeID.isEmpty }
  private var hasUnlistedConfiguredTheme: Bool {
    !themes.isEmpty && !snapshot.themeID.isEmpty
      && !themes.contains(where: { Self.matchesThemeID($0.id, snapshot.themeID) })
  }
  private static func matchesThemeID(_ left: String, _ right: String) -> Bool {
    let a = left.lowercased(), b = right.lowercased()
    if a == b { return true }
    let gothic: Set<String> = ["gothic-void-crusade", "preset-gothic-void-crusade"]
    return gothic.contains(a) && gothic.contains(b)
  }
  private var verifiedAppliedID: String? {
    guard !busy, snapshot.session == "active", snapshot.operation != "failed", snapshot.injectorAlive,
          snapshot.cdpOK, snapshot.codexRunning, !snapshot.themeID.isEmpty,
          snapshot.themeID == snapshot.appliedThemeID else { return nil }
    return snapshot.appliedThemeID
  }

  private func canDelete(themeID: String) -> Bool {
    !busy && themeID != snapshot.themeID
      && !(snapshot.session == "active" && themeID == snapshot.appliedThemeID)
  }

  private func applyFilter() {
    let q = searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if q.isEmpty {
      filteredThemes = themes
    } else {
      filteredThemes = themes.filter { theme in
        theme.name.lowercased().contains(q)
          || theme.id.lowercased().contains(q)
          || (theme.author?.lowercased().contains(q) ?? false)
      }
    }
  }

  private func syncCollectionSelection(scrollToSelected: Bool) {
    if let index = filteredThemes.firstIndex(where: { $0.id == selectedID }) {
      let indexPath = IndexPath(item: index, section: 0)
      collection.selectionIndexPaths = [indexPath]
      if scrollToSelected { collection.scrollToItems(at: [indexPath], scrollPosition: .nearestVerticalEdge) }
    } else {
      collection.selectionIndexPaths = []
    }
  }

  private func buildWindow() {
    artworkImageCache.countLimit = 64
    rootView.onLayout = { [weak self] in self?.layoutWindow() }
    rootView.onEscapeKey = { [weak self] in self?.handleEscapeKey() }
    rootView.onDragHover = { [weak self] hovering in
      guard let self, !self.busy else { return }
      self.dropOverlay.isHidden = !hovering
    }
    rootView.onDropFile = { [weak self] url in
      guard let self, !self.busy else { return }
      if url.pathExtension.lowercased() == "zip" {
        self.onAction(.importZIPFile(url))
      } else {
        self.onAction(.importImageFile(url))
      }
    }

    sidebar.material = .sidebar
    sidebar.blendingMode = .behindWindow
    sidebar.state = .active
    rootView.addSubview(sidebar)
    rootView.addSubview(sidebarDivider)
    rootView.addSubview(contentPane)

    navLibrary.active = true
    navLibrary.target = self
    navLibrary.action = #selector(showThemesSection)
    navCustomize.target = self
    navCustomize.action = #selector(openContextAppearanceFromSidebar)
    bind(navGallery, action: .openGallery)
    bind(navStudio, action: .openStudio)
    navGuide.target = self
    navGuide.action = #selector(showGuideFromSidebar)
    navSettings.shortcutText = "⌘,"
    bind(navSettings, action: .settings)

    sidebarVersionLabel.font = .monospacedDigitSystemFont(ofSize: 10.5, weight: .medium)
    sidebarVersionLabel.textColor = .tertiaryLabelColor
    sidebarVersionLabel.lineBreakMode = .byClipping

    sidebarUpdateButton.isBordered = false
    sidebarUpdateButton.font = .systemFont(ofSize: 10.5, weight: .medium)
    sidebarUpdateButton.alignment = .left
    sidebarUpdateButton.lineBreakMode = .byClipping
    sidebarUpdateButton.contentTintColor = .secondaryLabelColor
    sidebarUpdateButton.target = self
    sidebarUpdateButton.action = #selector(sidebarCheckUpdatesClicked)

    sidebarAppearanceButton.isBordered = false
    sidebarAppearanceButton.imagePosition = .imageOnly
    sidebarAppearanceButton.target = self
    sidebarAppearanceButton.action = #selector(sidebarAppearanceIconClicked)

    status.font = .systemFont(ofSize: 11.5, weight: .semibold)
    status.lineBreakMode = .byTruncatingTail
    statusThemeLabel.font = .systemFont(ofSize: 11, weight: .regular)
    statusThemeLabel.textColor = .secondaryLabelColor
    statusThemeLabel.lineBreakMode = .byTruncatingTail
    progress.style = .spinning
    progress.controlSize = .small
    codexButton.kind = .compactSecondary
    codexButton.symbolName = "macwindow"
    pauseButton.kind = .compactSecondary
    bind(codexButton, action: .openCodex)
    pauseButton.target = self
    pauseButton.action = #selector(togglePause)

    for view in [sessionDot, progress, status, statusThemeLabel, codexButton, pauseButton] {
      sessionCard.addSubview(view)
    }
    for view in [librarySectionLabel, navLibrary, navCustomize,
                 communitySectionLabel, navGallery, navStudio, navGuide,
                 sessionCard, sidebarBottomDivider, navSettings,
                 sidebarVersionLabel, sidebarUpdateButton, sidebarAppearanceButton] {
      sidebar.addSubview(view)
    }

    backButton.kind = .toolbar
    backButton.symbolName = "chevron.left"
    backButton.target = self
    backButton.action = #selector(showThemesSection)
    breadcrumbSlash.font = .systemFont(ofSize: 13)
    breadcrumbSlash.textColor = .tertiaryLabelColor
    editorThumb.crops = true
    editorThumb.cornerRadius = 4
    editorThumb.showsPlaceholderIcon = false
    libraryLabel.font = .systemFont(ofSize: 14.5, weight: .semibold)
    libraryLabel.lineBreakMode = .byTruncatingTail
    editorConnLabel.font = .systemFont(ofSize: 11.5, weight: .medium)
    editorConnLabel.lineBreakMode = .byTruncatingTail
    editorEditInCodexButton.kind = .compactSecondary
    editorEditInCodexButton.symbolName = "cursorarrow.rays"
    editorEditInCodexButton.target = self
    editorEditInCodexButton.action = #selector(triggerEditInCodexAction)
    editorApplyButton.kind = .primary
    editorApplyButton.target = self
    editorApplyButton.action = #selector(applyEditingThemeAction)

    searchField.controlSize = .regular
    searchField.font = .systemFont(ofSize: 12.5)
    searchField.sendsSearchStringImmediately = true
    searchField.delegate = self

    importButton.kind = .secondary
    importButton.symbolName = "plus"
    importImageButton.kind = .secondary
    importImageButton.symbolName = "photo.badge.plus"
    bind(importButton, action: .importZIP)
    bind(importImageButton, action: .chooseBackground)

    noticeLabel.font = .systemFont(ofSize: 12)
    noticeLabel.maximumNumberOfLines = 2
    noticeLabel.lineBreakMode = .byWordWrapping
    noticeRecoverButton.kind = .compactSecondary
    noticeRecoverButton.symbolName = "square.and.arrow.down"
    noticeRecoverButton.isHidden = true
    noticeRecoverButton.target = self
    noticeRecoverButton.action = #selector(recoverCurrentThemeAction)
    noticeBanner.addSubview(noticeLabel)
    noticeBanner.addSubview(noticeRecoverButton)

    flow.minimumInteritemSpacing = 16
    flow.minimumLineSpacing = 18
    collection.collectionViewLayout = flow
    collection.backgroundColors = [.clear]
    collection.isSelectable = true
    collection.allowsMultipleSelection = false
    collection.allowsEmptySelection = true
    collection.dataSource = self
    collection.delegate = self
    collection.register(ThemeCardItem.self, forItemWithIdentifier: NSUserInterfaceItemIdentifier("theme"))
    collection.onSpaceKey = { [weak self] in self?.openQuickLookForSelected() }
    collection.onDeleteKey = { [weak self] in self?.deleteSelected() }
    collection.onEscapeKey = { [weak self] in self?.handleEscapeKey() }
    scroll.documentView = collection
    scroll.hasVerticalScroller = true
    scroll.autohidesScrollers = true
    scroll.drawsBackground = false

    noSearchResultsLabel.font = .systemFont(ofSize: 14, weight: .medium)
    noSearchResultsLabel.textColor = .secondaryLabelColor
    noSearchResultsLabel.alignment = .center
    clearSearchButton.kind = .secondary
    clearSearchButton.target = self
    clearSearchButton.action = #selector(clearSearch)

    selectionBar.fill = NativeStyle.barFill
    selectionBar.topHairline = true
    preview.crops = true
    preview.cornerRadius = 6
    preview.onClick = { [weak self] in self?.openQuickLookForSelected() }
    previewCaption.font = .systemFont(ofSize: 10.5)
    previewCaption.textColor = .tertiaryLabelColor
    previewCaption.isHidden = true
    previewMessage.font = .systemFont(ofSize: 11.5)
    previewMessage.textColor = NativeStyle.orangeInk
    previewMessage.maximumNumberOfLines = 2
    previewMessage.lineBreakMode = .byTruncatingTail
    nameLabel.font = .systemFont(ofSize: 13.5, weight: .semibold)
    nameLabel.maximumNumberOfLines = 3
    nameLabel.lineBreakMode = .byWordWrapping
    (nameLabel.cell as? NSTextFieldCell)?.truncatesLastVisibleLine = true
    stateLabel.font = .systemFont(ofSize: 11.5, weight: .medium)
    stateLabel.lineBreakMode = .byTruncatingTail
    metadataLabel.font = .monospacedDigitSystemFont(ofSize: 11.5, weight: .regular)
    metadataLabel.textColor = .secondaryLabelColor
    metadataLabel.maximumNumberOfLines = 1
    metadataLabel.lineBreakMode = .byTruncatingTail

    sourceLinkButton.kind = .subtle
    sourceLinkButton.target = self
    sourceLinkButton.action = #selector(openSelectedThemeSource)
    sourceLinkButton.isHidden = true

    quickLookStripButton.target = self
    quickLookStripButton.action = #selector(openQuickLookAction)
    renameStripButton.target = self
    renameStripButton.action = #selector(renameSelectedAction)
    exportStripButton.target = self
    exportStripButton.action = #selector(exportSelectedAction)
    revealStripButton.target = self
    revealStripButton.action = #selector(revealSelectedAction)
    deleteStripButton.destructive = true
    deleteStripButton.target = self
    deleteStripButton.action = #selector(deleteSelected)

    appearanceButton.kind = .secondary
    appearanceButton.symbolName = "slider.horizontal.3"
    appearanceButton.target = self
    appearanceButton.action = #selector(openAppearanceForSelectedAction)
    applyButton.kind = .primary
    applyButton.target = self
    applyButton.action = #selector(applySelected)

    importButton.keyEquivalent = "o"
    importButton.keyEquivalentModifierMask = [.command]
    importImageButton.keyEquivalent = "n"
    importImageButton.keyEquivalentModifierMask = [.command, .shift]
    applyButton.keyEquivalent = "\r"
    applyButton.keyEquivalentModifierMask = [.command]
    appearanceButton.keyEquivalent = "e"
    appearanceButton.keyEquivalentModifierMask = [.command]

    for view in [preview, previewCaption, previewMessage, nameLabel, stateDot, stateLabel,
                 metadataLabel, sourceLinkButton, dockInnerDivider, actionToolStrip,
                 appearanceButton, applyButton] {
      selectionBar.addSubview(view)
    }

    emptyIcon.image = NSImage(systemSymbolName: "photo.stack", accessibilityDescription: nil)
    emptyIcon.contentTintColor = .tertiaryLabelColor
    emptyIcon.imageScaling = .scaleProportionallyDown
    emptyTitle.font = .systemFont(ofSize: 18, weight: .semibold)
    emptyTitle.alignment = .center
    emptyLabel.font = .systemFont(ofSize: 13)
    emptyLabel.textColor = .secondaryLabelColor
    emptyLabel.alignment = .center
    emptyRecoverButton.kind = .primary
    emptyRecoverButton.symbolName = "square.and.arrow.down"
    emptyRecoverButton.target = self
    emptyRecoverButton.action = #selector(recoverCurrentThemeAction)
    emptyImport.kind = .primary
    emptyImage.kind = .secondary
    emptyOpenFolder.kind = .secondary
    emptyOpenFolder.symbolName = "folder"
    bind(emptyImport, action: .importZIP)
    bind(emptyImage, action: .chooseBackground)
    bind(emptyOpenFolder, action: .openThemesFolder)

    appearanceView.isHidden = true
    appearanceView.onOpenCodex = { [weak self] in self?.onAction(.openCodex) }
    appearanceView.onPreview = { [weak self] id, values in
      guard let self else { return }
      if let host = self.appearanceHost {
        try host.previewAppearance(for: id, values: values)
      } else {
        var stored = self.fallbackAppearanceData(for: id)
        stored.current = values
        self.fallbackAppearanceStore[id] = stored
      }
    }
    appearanceView.onPreviewAsync = { [weak self] id, values, completion in
      guard let self else { completion(.failure(CocoaError(.userCancelled))); return }
      if let host = self.appearanceHost {
        host.previewAppearanceAsync(for: id, values: values, completion: completion)
      } else {
        do { try self.appearanceView.onPreview?(id, values); completion(.success(())) }
        catch { completion(.failure(error)) }
      }
    }
    appearanceView.onSave = { [weak self] id, values, selectedProfile, profiles, safeCSS in
      guard let self else { return }
      if let host = self.appearanceHost {
        try host.saveAppearance(for: id, values: values, selectedProfile: selectedProfile, profiles: profiles, safeCSS: safeCSS)
      } else {
        var stored = self.fallbackAppearanceData(for: id)
        stored.current = values
        if let safeCSS { stored.safeCSS = safeCSS }
        stored.selectedProfile = selectedProfile
        stored.profiles = profiles
        self.fallbackAppearanceStore[id] = stored
      }
    }
    appearanceView.onPreviewSafeCSSAsync = { [weak self] id, css, completion in
      guard let self else { completion(.failure(CocoaError(.userCancelled))); return }
      if let host = self.appearanceHost {
        host.previewSafeCSSAsync(for: id, css: css, completion: completion)
      } else {
        completion(.success(()))
      }
    }
    appearanceView.onSetPickModeAsync = { [weak self] id, active, completion in
      guard let self else { completion(.failure(CocoaError(.userCancelled))); return }
      if let host = self.appearanceHost {
        host.setPickPartModeAsync(for: id, active: active, completion: completion)
      } else {
        completion(.failure(CocoaError(.userCancelled)))
      }
    }
    appearanceView.onHighlightPart = { [weak self] id, part in
      self?.appearanceHost?.highlightPartAsync(for: id, part: part)
    }
    appearanceView.onCopyToTheme = { [weak self] sourceID, values, targetID in
      guard let self else { return }
      if let host = self.appearanceHost {
        try host.copyAppearance(from: sourceID, values: values, to: targetID)
      } else {
        var target = self.fallbackAppearanceData(for: targetID)
        target.current = values
        target.selectedProfile = nil
        self.fallbackAppearanceStore[targetID] = target
      }
    }
    appearanceView.onReloadLatest = { [weak self] id in
      guard let self else { return }
      do {
        try self.appearanceHost?.beginAppearanceEditing(for: id)
        self.hasActiveEditingSession = true
      } catch {
        self.showInlineNotice(
          self.text("Could not refresh appearance baseline: \(error.localizedDescription)",
                    "无法重新建立外观编辑基线：\(error.localizedDescription)"),
          isError: true
        )
        return
      }
      self.reloadAppearanceView(for: id, preserveDraft: false)
      self.appearanceView.syncLivePreviewAfterReload()
    }
    appearanceView.onExportZIP = { [weak self] id in
      self?.exportThemeWithDraftGuard(id: id)
    }
    appearanceView.onDirtyChanged = { [weak self] dirty in
      self?.navCustomize.hasUnsavedDot = dirty
    }
    appearanceView.onConnectionStateChanged = { [weak self] state in
      self?.updateEditorConnectionDisplay(state)
    }

    guideView.isHidden = true
    guideView.onOpenCustomize = { [weak self] in self?.openContextAppearanceFromSidebar() }
    guideView.onOpenSettings = { [weak self] in self?.showSettingsSection() }
    guideView.onOpenWebsite = { [weak self] in self?.onSettingsAction?(.openWebsite) }
    settingsView.isHidden = true
    settingsView.onAction = { [weak self] action in self?.onSettingsAction?(action) }

    for view in [backButton, breadcrumbSlash, editorThumb, libraryLabel, editorConnDot, editorConnLabel,
                 editorEditInCodexButton, editorApplyButton, countPill, searchField,
                 importButton, importImageButton,
                 topBarDivider, noticeBanner, scroll, noSearchResultsLabel, clearSearchButton,
                 selectionBar, emptyIcon, emptyTitle, emptyLabel, emptyRecoverButton, emptyImport, emptyImage, emptyOpenFolder,
                 appearanceView, guideView, settingsView] {
      contentPane.addSubview(view)
    }

    dropOverlay.isHidden = true
    quickLookOverlay.isHidden = true
    quickLookOverlay.onDismiss = { [weak self] in self?.dismissQuickLook() }
    quickLookOverlay.onStep = { [weak self] delta in self?.stepQuickLook(by: delta) }
    rootView.addSubview(dropOverlay)
    rootView.addSubview(quickLookOverlay)
    rootView.addSubview(floatingTip)

    let hoverHandler: (NSView, String?) -> Void = { [weak self] view, msg in
      self?.handleHoverTip(anchor: view, text: msg)
    }
    navCustomize.onHoverChanged = hoverHandler
    for stripBtn in actionToolStrip.buttons { stripBtn.onHoverChanged = hoverHandler }
    for pushBtn in [appearanceButton, applyButton, importButton, importImageButton, codexButton, pauseButton,
                    editorEditInCodexButton, editorApplyButton] {
      pushBtn.onHoverChanged = hoverHandler
    }

    for (view, identifier) in [
      (collection, "gallery"), (nameLabel, "selected-name"), (stateLabel, "selected-status"),
      (metadataLabel, "metadata"), (preview, "wallpaper"), (previewMessage, "wallpaper-message"),
      (previewCaption, "wallpaper-caption"), (status, "session-status"), (noticeLabel, "notice"),
      (applyButton, "apply"), (importButton, "import"), (importImageButton, "import-image"),
      (appearanceButton, "appearance"), (actionToolStrip, "action-strip"),
      (quickLookStripButton, "quick-look-action"), (renameStripButton, "rename"),
      (exportStripButton, "export"), (revealStripButton, "reveal"), (deleteStripButton, "delete"),
      (pauseButton, "pause"), (codexButton, "open-codex"),
      (noticeRecoverButton, "notice-recover"),
      (emptyTitle, "empty-title"), (emptyRecoverButton, "empty-recover"), (emptyImport, "empty-import"), (emptyOpenFolder, "empty-open-folder"),
      (searchField, "search"),
      (navLibrary, "nav-themes"), (navCustomize, "nav-customize"),
      (navGallery, "nav-gallery"), (navStudio, "nav-studio"), (navGuide, "nav-guide"), (navSettings, "nav-settings"),
      (sidebarVersionLabel, "sidebar-version"), (sidebarUpdateButton, "sidebar-updates"),
      (sidebarAppearanceButton, "appearance-mode-icon"),
      (guideView, "guide-workspace"), (settingsView, "settings-workspace"),
      (editorConnLabel, "appearance-connection"), (editorEditInCodexButton, "appearance-edit-in-codex"),
      (editorApplyButton, "appearance-apply"),
      (appearanceView, "appearance-workspace"),
      (quickLookOverlay, "quick-look")
    ] as [(NSView, String)] {
      view.identifier = NSUserInterfaceItemIdentifier("theme-library.\(identifier)")
      view.setAccessibilityIdentifier("theme-library.\(identifier)")
    }
    window?.initialFirstResponder = collection
    window?.recalculateKeyViewLoop()
  }

  private func fallbackAppearanceData(for themeID: String) -> ThemeAppearanceWorkspaceData {
    if let existing = fallbackAppearanceStore[themeID] {
      var copy = existing
      copy.isLiveTarget = themeID == snapshot.themeID
      copy.canEditInCodex = themeID == verifiedAppliedID
      return copy
    }
    let fresh = ThemeAppearanceWorkspaceData(
      themeID: themeID, current: ThemeAppearanceValues(), authoredTransparency: 30,
      selectedProfile: nil, profiles: [:], presets: [:],
      isLiveTarget: themeID == snapshot.themeID, canEditInCodex: themeID == verifiedAppliedID
    )
    fallbackAppearanceStore[themeID] = fresh
    return fresh
  }

  private func reloadAppearanceView(for themeID: String, preserveDraft: Bool) {
    guard let theme = themes.first(where: { $0.id == themeID }) else { return }
    let data = appearanceHost?.loadAppearance(for: themeID) ?? fallbackAppearanceData(for: themeID)
    let others = themes.filter { $0.id != themeID }
    let initialThumb = artworkImageCache.object(forKey: themeID as NSString)
      ?? ((themeID == previewThemeID) ? previewArtworkImage : nil)
    editorThumb.image = initialThumb
    editorThumb.needsDisplay = true
    let previousConnectionState = appearanceView.currentConnectionState
    appearanceView.load(theme: theme, data: data, artwork: initialThumb, otherThemes: others,
                        chinese: chinese, busy: busy, preserveDraft: preserveDraft)
    updateEditorConnectionDisplay(appearanceView.currentConnectionState)
    if !preserveDraft || previousConnectionState != .connecting {
      // Render the editor first, then initiate the handshake even without a slider edit.
      DispatchQueue.main.async { [weak self] in
        guard let self, self.hasActiveEditingSession,
              case .themeAppearance(let activeID) = self.activeView, activeID == themeID else { return }
        self.appearanceView.connectLivePreviewIfNeeded()
      }
    }
    editorEditInCodexButton.isHidden = !data.canEditInCodex
    editorEditInCodexButton.isEnabled = !busy
    editorApplyButton.isHidden = data.canEditInCodex
    editorApplyButton.isEnabled = !busy
    if initialThumb == nil {
      loadArtwork(themeID) { [weak self] artwork in
        guard let self, case .themeAppearance(let activeID) = self.activeView, activeID == themeID else { return }
        self.editorThumb.image = artwork?.image
        self.editorThumb.needsDisplay = true
        self.appearanceView.updateArtwork(artwork?.image)
      }
    }
    rootView.needsLayout = true
  }

  private func updateEditorConnectionDisplay(_ state: ThemeAppearanceConnectionState) {
    switch state {
    case .verifiedLive:
      editorConnDot.color = .systemGreen
      editorConnLabel.stringValue = text("Live preview", "实时预览")
      editorConnLabel.textColor = NativeStyle.greenInk
    case .connecting:
      editorConnDot.color = .systemOrange
      editorConnLabel.stringValue = text("Connecting…", "连接中…")
      editorConnLabel.textColor = NativeStyle.orangeInk
    case .disconnected:
      editorConnDot.color = .tertiaryLabelColor
      editorConnLabel.stringValue = text("Offline edit", "离线编辑")
      editorConnLabel.textColor = .secondaryLabelColor
    case .previewFailed:
      editorConnDot.color = .systemRed
      editorConnLabel.stringValue = text("Preview failed", "预览失败")
      editorConnLabel.textColor = NativeStyle.redInk
    }
    editorConnLabel.toolTip = editorConnLabel.stringValue
    rootView.needsLayout = true
  }

  private func openAppearance(for themeID: String) {
    guard themes.contains(where: { $0.id == themeID }) else { return }
    if case .themeAppearance(let currentID) = activeView {
      if Self.matchesThemeID(currentID, themeID) { return }
      guardLeaveAppearance { [weak self] in
        self?.enterAppearanceUnchecked(for: themeID)
      }
      return
    }
    enterAppearanceUnchecked(for: themeID)
  }

  private func enterAppearanceUnchecked(for themeID: String) {
    dismissHoverTip()
    endAppearanceSessionIfNeeded()
    do {
      try appearanceHost?.beginAppearanceEditing(for: themeID)
      appearanceHost?.setPickedPartHandler { [weak self] part in
        guard let self else { return }
        self.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        self.appearanceView.handlePickedPart(part)
      }
      hasActiveEditingSession = true
    } catch {
      showInlineNotice(
        text("Could not open appearance editor: \(error.localizedDescription)",
             "无法打开外观编辑器：\(error.localizedDescription)"),
        isError: true
      )
      return
    }
    selectedID = themeID
    activeView = .themeAppearance(themeID)
    refreshSectionVisibility()
    reloadAppearanceView(for: themeID, preserveDraft: false)
    rootView.needsLayout = true
  }

  private func endAppearanceSessionIfNeeded() {
    guard hasActiveEditingSession else { return }
    hasActiveEditingSession = false
    do {
      try appearanceHost?.endAppearanceEditing()
    } catch {
      showInlineNotice(
        text("Appearance session closed with a cleanup warning: \(error.localizedDescription)",
             "退出外观编辑时清理会话失败：\(error.localizedDescription)"),
        isError: true
      )
    }
  }

  private func showInlineNotice(_ message: String, isError: Bool) {
    noticeBanner.isError = isError
    noticeLabel.stringValue = message
    noticeLabel.textColor = isError ? NativeStyle.redInk : .secondaryLabelColor
    noticeLabel.toolTip = message
    noticeLabel.isHidden = message.isEmpty
    noticeBanner.isHidden = message.isEmpty && noticeRecoverButton.isHidden
    rootView.needsLayout = true
  }

  private func showQuickLook(for theme: SavedThemeOption) {
    dismissHoverTip()
    quickLookThemeID = theme.id
    let list = filteredThemes.isEmpty ? themes : filteredThemes
    let idx = list.firstIndex(where: { $0.id == theme.id })
    let countPrefix = idx.map { "\($0 + 1) / \(list.count)" }
    quickLookOverlay.showsNavigation = list.count > 1
    quickLookOverlay.titleLabel.stringValue = theme.name
    quickLookOverlay.closeButton.title = text("Close", "关闭")
    let cachedImage = artworkImageCache.object(forKey: theme.id as NSString)
      ?? ((theme.id == previewThemeID) ? previewArtworkImage : nil)
    quickLookOverlay.imageView.image = cachedImage
    quickLookOverlay.subtitleLabel.stringValue = text("Wallpaper preview", "壁纸预览")
    quickLookOverlay.isHidden = false
    quickLookOverlay.needsLayout = true
    window?.makeFirstResponder(quickLookOverlay)
    loadArtwork(theme.id) { [weak self] artwork in
      guard let self, !self.quickLookOverlay.isHidden, self.quickLookThemeID == theme.id else { return }
      self.quickLookOverlay.imageView.image = artwork?.image
      self.quickLookOverlay.imageView.needsDisplay = true
      var parts: [String] = []
      if let countPrefix, list.count > 1 { parts.append(countPrefix) }
      if let author = theme.author { parts.append(self.text("by \(author)", "作者：\(author)")) }
      if let artwork { parts.append("\(artwork.width) × \(artwork.height)  ·  \(artwork.filename)") }
      parts.append(list.count > 1
        ? self.text("← → to browse · Space or Esc to close", "← → 切换壁纸 · 空格或 Esc 关闭")
        : self.text("Press Space or Esc to close", "按空格或 Esc 关闭"))
      self.quickLookOverlay.subtitleLabel.stringValue = parts.joined(separator: "  ·  ")
    }
  }

  private func stepQuickLook(by delta: Int) {
    let list = filteredThemes.isEmpty ? themes : filteredThemes
    guard list.count > 1 else { return }
    let currentIndex = list.firstIndex(where: { $0.id == quickLookThemeID }) ?? 0
    let nextIndex = (currentIndex + delta + list.count) % list.count
    let nextTheme = list[nextIndex]
    selectedID = nextTheme.id
    updatingSelection = true
    syncCollectionSelection(scrollToSelected: true)
    updatingSelection = false
    refreshDetail()
    refreshButtons()
    showQuickLook(for: nextTheme)
  }

  private func dismissQuickLook() {
    guard !quickLookOverlay.isHidden else { return }
    quickLookOverlay.isHidden = true
    quickLookThemeID = nil
    if activeView == .themes {
      window?.makeFirstResponder(collection)
    }
  }

  private var contextAppearanceTheme: SavedThemeOption? {
    if case .themeAppearance(let id) = activeView, let active = themes.first(where: { $0.id == id }) {
      return active
    }
    return selected ?? themes.first(where: { $0.id == snapshot.themeID }) ?? themes.first
  }

  private func refreshSectionVisibility() {
    let inThemes = activeView == .themes
    let inGuide = activeView == .guide
    let inSettings = activeView == .settings
    let inAppearance: Bool
    let appearanceThemeName: String
    if case .themeAppearance(let id) = activeView {
      inAppearance = true
      appearanceThemeName = themes.first(where: { $0.id == id })?.name ?? id
    } else {
      inAppearance = false
      appearanceThemeName = ""
    }

    navLibrary.active = inThemes
    navCustomize.active = inAppearance
    navGuide.active = inGuide
    navSettings.active = inSettings
    if let ctxTheme = contextAppearanceTheme {
      navCustomize.isHidden = false
      navCustomize.subtitle = ctxTheme.name
      navCustomize.isEnabled = !busy
      navCustomize.hasUnsavedDot = (inAppearance || suspendedAppearanceThemeID != nil) && appearanceView.hasUnsavedChanges
      navCustomize.toolTip = text("Customize appearance & profiles for “\(ctxTheme.name)” (⌘E)",
                                  "自定义「\(ctxTheme.name)」的外观参数与独立方案 (⌘E)")
      navCustomize.hoverMessage = navCustomize.toolTip
      navCustomize.setAccessibilityLabel(text("Customize appearance for \(ctxTheme.name)", "自定义 \(ctxTheme.name) 外观"))
    } else {
      navCustomize.isHidden = true
      navCustomize.subtitle = ""
      navCustomize.hasUnsavedDot = false
    }

    let emptyLibrary = themes.isEmpty
    let emptySearch = !emptyLibrary && filteredThemes.isEmpty

    appearanceView.isHidden = !inAppearance
    guideView.isHidden = !inGuide
    settingsView.isHidden = !inSettings

    for view in [emptyIcon, emptyTitle, emptyLabel, emptyImport, emptyImage] {
      view.isHidden = !inThemes || !emptyLibrary
    }
    emptyRecoverButton.isHidden = !inThemes || !hasLegacyOnlyActiveTheme
    emptyOpenFolder.isHidden = !inThemes || !hasLegacyOnlyActiveTheme
    emptyImport.kind = hasLegacyOnlyActiveTheme ? .secondary : .primary
    noticeRecoverButton.isHidden = !inThemes || !hasUnlistedConfiguredTheme
    noSearchResultsLabel.isHidden = !inThemes || !emptySearch
    clearSearchButton.isHidden = !inThemes || !emptySearch
    scroll.isHidden = !inThemes || emptyLibrary || emptySearch
    selectionBar.isHidden = !inThemes || emptyLibrary || selected == nil

    backButton.isHidden = !inAppearance
    breadcrumbSlash.isHidden = !inAppearance
    editorThumb.isHidden = !inAppearance
    editorConnDot.isHidden = !inAppearance
    editorConnLabel.isHidden = !inAppearance
    if !inAppearance {
      editorEditInCodexButton.isHidden = true
      editorApplyButton.isHidden = true
    }
    searchField.isHidden = !inThemes || emptyLibrary
    importButton.isHidden = !inThemes || emptyLibrary
    importImageButton.isHidden = !inThemes || emptyLibrary

    if inThemes {
      libraryLabel.stringValue = text("My Themes", "我的主题")
      countPill.text = chinese ? "\(themes.count) 套" : "\(themes.count)"
      countPill.isHidden = false
    } else if inGuide {
      libraryLabel.stringValue = text("User Guide", "使用指南")
      countPill.isHidden = true
    } else if inSettings {
      libraryLabel.stringValue = text("Settings & Maintenance", "设置与维护")
      countPill.isHidden = true
    } else {
      backButton.title = text("My Themes", "我的主题")
      libraryLabel.stringValue = appearanceThemeName
      countPill.isHidden = true
    }
  }

  private func layoutWindow() {
    let size = rootView.bounds.size
    let compact = size.width < 880 || size.height < 580
    let sidebarWidth: CGFloat = compact ? 196 : 216
    let contentWidth = max(320, size.width - sidebarWidth - 1)

    sidebar.frame = NSRect(x: 0, y: 0, width: sidebarWidth, height: size.height)
    sidebarDivider.frame = NSRect(x: sidebarWidth, y: 0, width: 1, height: size.height)
    contentPane.frame = NSRect(x: sidebarWidth + 1, y: 0, width: contentWidth, height: size.height)
    dropOverlay.frame = NSRect(origin: .zero, size: size)
    quickLookOverlay.frame = NSRect(origin: .zero, size: size)

    layoutSidebar(width: sidebarWidth, height: size.height, compact: compact)
    layoutContentPane(width: contentWidth, height: size.height, compact: compact)
  }

  private func layoutSidebar(width: CGFloat, height: CGFloat, compact: Bool) {
    let pad: CGFloat = 10
    let rowWidth = width - pad * 2
    let rowHeight: CGFloat = 30
    var y: CGFloat = 46

    librarySectionLabel.frame = NSRect(x: pad + 8, y: y, width: rowWidth - 16, height: 15)
    y += 19
    navLibrary.frame = NSRect(x: pad, y: y, width: rowWidth, height: rowHeight)
    y += rowHeight + 3

    if !navCustomize.isHidden {
      navCustomize.frame = NSRect(x: pad, y: y, width: rowWidth, height: 40)
      y += 40 + 14
    } else {
      y += 12
    }

    communitySectionLabel.frame = NSRect(x: pad + 8, y: y, width: rowWidth - 16, height: 15)
    y += 19
    navGallery.frame = NSRect(x: pad, y: y, width: rowWidth, height: rowHeight)
    y += rowHeight + 3
    navStudio.frame = NSRect(x: pad, y: y, width: rowWidth, height: rowHeight)
    y += rowHeight + 3
    navGuide.frame = NSRect(x: pad, y: y, width: rowWidth, height: rowHeight)

    // Bottom utility strip: [vX.Y.Z] [Check Updates]  <flex spacer>  [Light/Dark Icon]
    let utilH: CGFloat = 24
    let utilY = height - 8 - utilH
    let iconW: CGFloat = 24
    sidebarAppearanceButton.frame = NSRect(x: width - pad - iconW, y: utilY, width: iconW, height: utilH)
    let verX = pad + 8
    let verW = sidebarVersionLabel.stringValue.isEmpty
      ? 0
      : ceil(sidebarVersionLabel.intrinsicContentSize.width) + 4
    sidebarVersionLabel.frame = NSRect(x: verX, y: utilY + 4, width: verW, height: 16)
    let updX = verW > 0 ? (verX + verW + 6) : verX
    let maxUpdW = max(44, sidebarAppearanceButton.frame.minX - 6 - updX)
    let updW = min(maxUpdW, ceil(sidebarUpdateButton.intrinsicContentSize.width) + 6)
    sidebarUpdateButton.frame = NSRect(x: updX, y: utilY, width: updW, height: utilH)

    let settingsY = utilY - 4 - rowHeight
    let bottomDividerY = settingsY - 8
    sidebarBottomDivider.frame = NSRect(x: pad, y: bottomDividerY, width: rowWidth, height: 1)
    navSettings.frame = NSRect(x: pad, y: settingsY, width: rowWidth, height: rowHeight)

    let hasSubline = !statusThemeLabel.isHidden && !statusThemeLabel.stringValue.isEmpty
    let cardH: CGFloat = hasSubline ? 82 : 66
    let cardY = bottomDividerY - 10 - cardH
    sessionCard.frame = NSRect(x: pad, y: cardY, width: rowWidth, height: cardH)

    let innerPad: CGFloat = 10
    let innerW = rowWidth - innerPad * 2
    sessionDot.frame = NSRect(x: innerPad, y: 13, width: 7, height: 7)
    progress.frame = NSRect(x: innerPad - 2, y: 10, width: 13, height: 13)
    status.frame = NSRect(x: innerPad + 13, y: 9, width: max(40, innerW - 13), height: 16)
    if hasSubline {
      statusThemeLabel.frame = NSRect(x: innerPad + 13, y: 26, width: max(40, innerW - 13), height: 15)
    } else {
      statusThemeLabel.frame = .zero
    }

    let btnY = cardH - 9 - 26
    let gap: CGFloat = 6
    let codexW = compact ? floor((innerW - gap) * 0.52) : floor((innerW - gap) * 0.60)
    codexButton.title = compact ? "Codex" : text("Open Codex", "打开 Codex")
    codexButton.frame = NSRect(x: innerPad, y: btnY, width: codexW, height: 26)
    pauseButton.frame = NSRect(x: innerPad + codexW + gap, y: btnY, width: innerW - codexW - gap, height: 26)
  }

  private func layoutContentPane(width: CGFloat, height: CGFloat, compact: Bool) {
    let topBarHeight: CGFloat = 50
    let pad: CGFloat = compact ? 16 : 22

    var rightCursor = width - pad
    let wantsSearch = activeView == .themes && !themes.isEmpty

    if !backButton.isHidden {
      searchField.isHidden = true
      let actionBtn: MacPushButton? = !editorEditInCodexButton.isHidden ? editorEditInCodexButton
        : (!editorApplyButton.isHidden ? editorApplyButton : nil)
      if let actionBtn {
        let bw = max(92, ceil(actionBtn.intrinsicContentSize.width))
        let bh: CGFloat = actionBtn === editorApplyButton ? 28 : 26
        actionBtn.frame = NSRect(x: rightCursor - bw, y: floor((topBarHeight - bh) / 2), width: bw, height: bh)
        rightCursor = actionBtn.frame.minX - 10
      }

      let backW = ceil(backButton.intrinsicContentSize.width)
      backButton.frame = NSRect(x: pad - 6, y: 12, width: backW, height: 26)
      breadcrumbSlash.frame = NSRect(x: backButton.frame.maxX + 2, y: 15, width: 10, height: 18)
      editorThumb.frame = NSRect(x: breadcrumbSlash.frame.maxX + 4, y: 17, width: 24, height: 16)

      let connFont = editorConnLabel.font ?? NSFont.systemFont(ofSize: 11.5, weight: .medium)
      let connW = ceil((editorConnLabel.stringValue as NSString).size(withAttributes: [.font: connFont]).width) + 4
      let titleX = editorThumb.frame.maxX + 8
      let titleFont = libraryLabel.font ?? NSFont.systemFont(ofSize: 14.5, weight: .semibold)
      let measuredTitleW = ceil((libraryLabel.stringValue as NSString).size(withAttributes: [.font: titleFont]).width) + 4
      let availForTitleAndConn = max(80, rightCursor - titleX)
      let connNeed = 10 + 7 + 5 + connW
      if availForTitleAndConn > connNeed + 80 {
        let titleW = min(measuredTitleW, availForTitleAndConn - connNeed)
        libraryLabel.frame = NSRect(x: titleX, y: 15, width: titleW, height: 19)
        editorConnDot.isHidden = false
        editorConnLabel.isHidden = false
        editorConnDot.frame = NSRect(x: libraryLabel.frame.maxX + 10, y: 22, width: 6.5, height: 6.5)
        editorConnLabel.frame = NSRect(x: editorConnDot.frame.maxX + 5, y: 17, width: connW, height: 16)
      } else {
        libraryLabel.frame = NSRect(x: titleX, y: 15, width: availForTitleAndConn, height: 19)
        editorConnDot.isHidden = true
        editorConnLabel.isHidden = true
      }
    } else {
      if !importImageButton.isHidden {
        let imgW = ceil(importImageButton.intrinsicContentSize.width)
        importImageButton.frame = NSRect(x: rightCursor - imgW, y: 11, width: imgW, height: 28)
        rightCursor = importImageButton.frame.minX - 8
      }
      if !importButton.isHidden {
        let zipW = ceil(importButton.intrinsicContentSize.width)
        importButton.frame = NSRect(x: rightCursor - zipW, y: 11, width: zipW, height: 28)
        rightCursor = importButton.frame.minX - 10
      }

      let titleFont = libraryLabel.font ?? NSFont.systemFont(ofSize: 14.5, weight: .semibold)
      let measuredTitleW = ceil((libraryLabel.stringValue as NSString).size(withAttributes: [.font: titleFont]).width) + 6
      let maxTitleW = wantsSearch ? min(180, max(90, rightCursor - pad - 12)) : max(120, rightCursor - pad - 12)
      let titleWidth = min(maxTitleW, measuredTitleW)
      libraryLabel.frame = NSRect(x: pad, y: 15, width: titleWidth, height: 20)

      let pillW: CGFloat = countPill.isHidden ? 0 : countPill.preferredWidth
      countPill.frame = NSRect(x: libraryLabel.frame.maxX + 8, y: 15, width: pillW, height: 20)

      if wantsSearch {
        let leftEdge = (countPill.isHidden ? libraryLabel.frame.maxX : countPill.frame.maxX) + 12
        let maxSearchW = rightCursor - leftEdge
        if maxSearchW >= 104 {
          let sw = min(compact ? 168 : 220, maxSearchW)
          searchField.isHidden = false
          searchField.frame = NSRect(x: rightCursor - sw, y: 12, width: sw, height: 26)
        } else {
          searchField.isHidden = true
        }
      } else {
        searchField.isHidden = true
      }
    }

    topBarDivider.frame = NSRect(x: 0, y: topBarHeight, width: width, height: 1)
    var cursorY = topBarHeight + 1

    if !noticeBanner.isHidden {
      let showRecover = !noticeRecoverButton.isHidden
      let recoverW: CGFloat = showRecover ? max(128, ceil(noticeRecoverButton.intrinsicContentSize.width)) : 0
      let textWidth = max(120, width - pad * 2 - (showRecover ? recoverW + 12 : 0))
      let measured = NSAttributedString(
        string: noticeLabel.stringValue,
        attributes: [.font: noticeLabel.font ?? NSFont.systemFont(ofSize: 12)]
      ).boundingRect(with: NSSize(width: textWidth, height: 38), options: [.usesLineFragmentOrigin, .usesFontLeading])
      let textHeight = min(32, max(16, ceil(measured.height)))
      let bannerHeight = max(showRecover ? 36 : 30, textHeight + 14)
      noticeBanner.frame = NSRect(x: 0, y: cursorY, width: width, height: bannerHeight)
      noticeLabel.frame = NSRect(x: pad, y: floor((bannerHeight - textHeight) / 2), width: textWidth, height: textHeight)
      if showRecover {
        noticeRecoverButton.frame = NSRect(x: width - pad - recoverW, y: floor((bannerHeight - 24) / 2), width: recoverW, height: 24)
      }
      cursorY += bannerHeight
    }

    if case .themeAppearance = activeView {
      appearanceView.frame = NSRect(x: 0, y: cursorY, width: width, height: max(0, height - cursorY))
      return
    }
    if activeView == .guide {
      guideView.frame = NSRect(x: 0, y: cursorY, width: width, height: max(0, height - cursorY))
      return
    }
    if activeView == .settings {
      settingsView.frame = NSRect(x: 0, y: cursorY, width: width, height: max(0, height - cursorY))
      return
    }

    if themes.isEmpty {
      let centerY = cursorY + floor((height - cursorY) * 0.36)
      emptyIcon.frame = NSRect(x: floor((width - 42) / 2), y: centerY - 58, width: 42, height: 36)
      emptyTitle.frame = NSRect(x: pad, y: centerY - 10, width: width - pad * 2, height: 26)
      let labelW = min(560, max(240, width - pad * 2 - 24))
      let measuredEmpty = NSAttributedString(
        string: emptyLabel.stringValue,
        attributes: [.font: emptyLabel.font ?? NSFont.systemFont(ofSize: 13)]
      ).boundingRect(with: NSSize(width: labelW, height: 90), options: [.usesLineFragmentOrigin, .usesFontLeading])
      let labelH = max(40, ceil(measuredEmpty.height) + 4)
      emptyLabel.frame = NSRect(x: floor((width - labelW) / 2), y: centerY + 20, width: labelW, height: labelH)
      let btnY = emptyLabel.frame.maxY + 18
      let w1 = max(116, ceil(emptyImport.intrinsicContentSize.width))
      let w2 = max(124, ceil(emptyImage.intrinsicContentSize.width))
      if !emptyRecoverButton.isHidden {
        let rw = max(180, ceil(emptyRecoverButton.intrinsicContentSize.width))
        emptyRecoverButton.frame = NSRect(x: floor((width - rw) / 2), y: btnY, width: rw, height: 30)
        let row2Y = btnY + 40
        let w3 = max(128, ceil(emptyOpenFolder.intrinsicContentSize.width))
        let total = w1 + 10 + w2 + 10 + w3
        let startX = floor((width - total) / 2)
        emptyImport.frame = NSRect(x: startX, y: row2Y, width: w1, height: 28)
        emptyImage.frame = NSRect(x: startX + w1 + 10, y: row2Y, width: w2, height: 28)
        emptyOpenFolder.frame = NSRect(x: emptyImage.frame.maxX + 10, y: row2Y, width: w3, height: 28)
      } else {
        let startX = floor((width - (w1 + 10 + w2)) / 2)
        emptyImport.frame = NSRect(x: startX, y: btnY, width: w1, height: 28)
        emptyImage.frame = NSRect(x: startX + w1 + 10, y: btnY, width: w2, height: 28)
      }
      return
    }

    if filteredThemes.isEmpty {
      let cy = cursorY + floor((height - cursorY) * 0.42)
      noSearchResultsLabel.frame = NSRect(x: pad, y: cy - 16, width: width - pad * 2, height: 22)
      let cw = max(108, clearSearchButton.intrinsicContentSize.width)
      clearSearchButton.frame = NSRect(x: floor((width - cw) / 2), y: cy + 16, width: cw, height: 28)
    }

    let barHeight: CGFloat
    if selectionBar.isHidden {
      barHeight = 0
    } else {
      let primaryGap: CGFloat = 8
      appearanceButton.symbolName = "slider.horizontal.3"
      let applyWidth = max(compact ? 84 : 96, ceil(applyButton.intrinsicContentSize.width))
      let appearanceWidth = max(compact ? 94 : 108, ceil(appearanceButton.intrinsicContentSize.width))
      let primaryActionsWidth = appearanceWidth + primaryGap + applyWidth

      let swatchWidth: CGFloat = compact ? 44 : 48
      let swatchHeight: CGFloat = compact ? 28 : 30
      let textX = pad + swatchWidth + (compact ? 10 : 12)
      let infoWidth = max(140, width - pad - primaryActionsWidth - 14 - textX)

      let hasSourceLink = selected?.sourceURL != nil
      let titleFont = nameLabel.font ?? NSFont.systemFont(ofSize: 13.5, weight: .semibold)
      let singleLineTitleW = ceil((nameLabel.stringValue as NSString).size(withAttributes: [.font: titleFont]).width) + 4
      let sourceBtnW: CGFloat = hasSourceLink ? min(136, ceil(sourceLinkButton.intrinsicContentSize.width)) : 0
      let placeSourceOnTitleLine = hasSourceLink && (singleLineTitleW + 6 + sourceBtnW <= infoWidth)

      let titleLayoutW = placeSourceOnTitleLine ? singleLineTitleW : infoWidth
      let measuredTitle = NSAttributedString(
        string: nameLabel.stringValue,
        attributes: [.font: titleFont]
      ).boundingRect(with: NSSize(width: titleLayoutW, height: 52),
                     options: [.usesLineFragmentOrigin, .usesFontLeading]).height
      let titleHeight = min(52, max(17, ceil(measuredTitle) + 1))
      let hasMissingMsg = !previewMessage.isHidden
      let hasMeta = !rawMetadata.isEmpty
      let secondLineHeight: CGFloat = 15
      let missingMsgHeight: CGFloat = hasMissingMsg
        ? min(28, max(15, ceil(NSAttributedString(
          string: previewMessage.stringValue,
          attributes: [.font: previewMessage.font ?? NSFont.systemFont(ofSize: 11.5)]
        ).boundingRect(with: NSSize(width: infoWidth, height: 30),
                       options: [.usesLineFragmentOrigin, .usesFontLeading]).height)))
        : 0

      let stateFont = stateLabel.font ?? NSFont.systemFont(ofSize: 11.5, weight: .medium)
      let dotVisible = !stateDot.isHidden
      let stateW = min(infoWidth - (dotVisible ? 11 : 0),
                       ceil((stateLabel.stringValue as NSString).size(withAttributes: [.font: stateFont]).width) + 6)
      let metaFont = metadataLabel.font ?? NSFont.monospacedDigitSystemFont(ofSize: 11.5, weight: .regular)
      let inlineMetaX = (dotVisible ? textX + 11 : textX) + stateW + 8
      let inlineMetaAvail = max(0, textX + infoWidth - inlineMetaX)
      let fullInlineMeta = "· \(rawMetadata)"
      let shortInlineMeta = "· \(shortMetadata)"
      let fullInlineW = ceil((fullInlineMeta as NSString).size(withAttributes: [.font: metaFont]).width) + 4
      let shortInlineW = ceil((shortInlineMeta as NSString).size(withAttributes: [.font: metaFont]).width) + 4
      let placeMetaInline = hasMeta && !hasMissingMsg && (fullInlineW <= inlineMetaAvail || shortInlineW <= inlineMetaAvail)

      let thirdLineHeight: CGFloat = hasMissingMsg ? missingMsgHeight : ((hasMeta && !placeMetaInline) ? 15 : 0)
      let textBlockHeight = titleHeight + 3 + secondLineHeight + (thirdLineHeight > 0 ? 2 + thirdLineHeight : 0)
      let topTierHeight = max(compact ? 48 : 50, textBlockHeight + 14)
      let utilityTierHeight: CGFloat = 31
      barHeight = topTierHeight + 1 + utilityTierHeight

      selectionBar.frame = NSRect(x: 0, y: height - barHeight, width: width, height: barHeight)
      preview.frame = NSRect(x: pad, y: floor((topTierHeight - swatchHeight) / 2), width: swatchWidth, height: swatchHeight)

      let topY = floor((topTierHeight - textBlockHeight) / 2)
      nameLabel.frame = NSRect(x: textX, y: topY, width: titleLayoutW, height: titleHeight)
      if placeSourceOnTitleLine {
        sourceLinkButton.isHidden = false
        sourceLinkButton.frame = NSRect(x: nameLabel.frame.maxX + 5, y: topY - 1, width: sourceBtnW, height: 18)
      } else {
        sourceLinkButton.isHidden = true
      }

      let stateY = topY + titleHeight + 3
      stateDot.frame = NSRect(x: textX, y: stateY + 4.5, width: 6.5, height: 6.5)
      let stateX = dotVisible ? textX + 11 : textX
      stateLabel.frame = NSRect(x: stateX, y: stateY, width: stateW, height: secondLineHeight)

      if hasMissingMsg {
        metadataLabel.stringValue = ""
        metadataLabel.frame = .zero
        previewMessage.frame = NSRect(x: textX, y: stateY + secondLineHeight + 2, width: infoWidth, height: missingMsgHeight)
      } else if hasMeta {
        if placeMetaInline {
          let chosen = fullInlineW <= inlineMetaAvail ? fullInlineMeta : shortInlineMeta
          metadataLabel.stringValue = chosen
          let chosenW = min(inlineMetaAvail, ceil((chosen as NSString).size(withAttributes: [.font: metaFont]).width) + 4)
          metadataLabel.frame = NSRect(x: inlineMetaX, y: stateY, width: chosenW, height: secondLineHeight)
        } else {
          let fullW = ceil((rawMetadata as NSString).size(withAttributes: [.font: metaFont]).width) + 4
          metadataLabel.stringValue = fullW <= infoWidth ? rawMetadata : shortMetadata
          metadataLabel.frame = NSRect(x: textX, y: stateY + secondLineHeight + 2, width: infoWidth, height: 15)
        }
      } else {
        metadataLabel.stringValue = ""
        metadataLabel.frame = .zero
      }

      let primaryBtnH: CGFloat = 28
      let actionY = floor((topTierHeight - primaryBtnH) / 2)
      applyButton.frame = NSRect(x: width - pad - applyWidth, y: actionY, width: applyWidth, height: primaryBtnH)
      appearanceButton.frame = NSRect(x: applyButton.frame.minX - primaryGap - appearanceWidth,
                                      y: actionY, width: appearanceWidth, height: primaryBtnH)

      dockInnerDivider.frame = NSRect(x: pad, y: topTierHeight, width: max(0, width - pad * 2), height: 1)
      actionToolStrip.frame = NSRect(x: pad, y: topTierHeight + 1, width: max(0, width - pad * 2), height: utilityTierHeight)
      actionToolStrip.needsLayout = true
    }

    scroll.frame = NSRect(x: 0, y: cursorY, width: width, height: max(0, height - cursorY - barHeight))

    let insetX = pad - 4
    let spacing: CGFloat = compact ? 12 : 16
    flow.minimumInteritemSpacing = spacing
    flow.minimumLineSpacing = compact ? 14 : 18
    flow.sectionInset = NSEdgeInsets(top: compact ? 14 : 20, left: insetX, bottom: 20, right: insetX)
    let columns: CGFloat = width >= 980 ? 3 : 2
    let available = max(240, scroll.contentSize.width - insetX * 2 - (columns - 1) * spacing)
    let itemWidth = floor(available / columns)
    let coverHeight = floor(max(120, itemWidth - 8) * 0.60)
    let itemSize = NSSize(width: max(160, itemWidth), height: coverHeight + 50)
    if flow.itemSize != itemSize {
      flow.itemSize = itemSize
      flow.invalidateLayout()
    }
  }

  private func localize() {
    window?.title = text("Dream Skin — Theme Library", "Dream Skin — 主题库")
    librarySectionLabel.stringValue = text("Library", "主题")
    communitySectionLabel.stringValue = text("Explore & Help", "发现与帮助")
    navLibrary.title = text("My Themes", "我的主题")
    navLibrary.badgeText = "\(themes.count)"
    navCustomize.title = text("Customize", "自定义外观")
    navGallery.title = text("Theme Gallery", "主题广场")
    navGallery.toolTip = text("Opens dreamskin.cc gallery in your browser", "在浏览器中打开 DreamSkin.cc 主题广场")
    navStudio.title = text("Online Studio", "在线 Studio")
    navStudio.toolTip = text("Opens DreamSkin Online Studio in your browser", "在浏览器中打开在线 Studio")
    navGuide.title = text("User Guide", "使用指南")
    navGuide.toolTip = text("Quick start, part picking tips, and shortcuts", "快速上手、部件点选技巧与快捷键说明")
    navSettings.title = text("Settings", "设置与维护")
    navSettings.toolTip = text("Settings & Maintenance (⌘,)", "设置与维护 (⌘,)")
    guideView.update(chinese: chinese)
    refreshSidebarUtilityStrip()

    editorEditInCodexButton.title = text("Edit in Codex", "在 Codex 中点选")
    editorEditInCodexButton.toolTip = text("Pick and tune live elements inside the Codex window", "在已应用的 Codex 窗口中直接点选调试")
    editorEditInCodexButton.hoverMessage = editorEditInCodexButton.toolTip
    editorApplyButton.title = text("Apply Theme", "应用此主题")
    editorApplyButton.toolTip = text("Apply this theme to Codex", "将此主题应用到 Codex")
    editorApplyButton.hoverMessage = editorApplyButton.toolTip

    searchField.placeholderString = text("Search themes", "搜索主题")
    noSearchResultsLabel.stringValue = text("No themes match your search.", "没有找到匹配的主题。")
    clearSearchButton.title = text("Clear Search", "清除搜索")

    dropOverlay.titleLabel.stringValue = text("Drop ZIP or Image to Import", "松开以导入主题包或图片")
    dropOverlay.subtitleLabel.stringValue = text("Saves to your library without changing Codex.", "仅保存到主题库，不会自动更改 Codex。")

    collection.setAccessibilityLabel(text("Saved themes. Select to preview; apply explicitly.", "已保存主题。选择仅预览，点击应用才生效。"))
    importButton.title = text("Import ZIP…", "导入 ZIP…")
    importImageButton.title = text("New from Image…", "从图片新建…")
    emptyImport.title = importButton.title
    emptyImage.title = importImageButton.title
    appearanceButton.title = text("Customize", "自定义外观")
    codexButton.title = text("Open Codex", "打开 Codex")
    let isActive = snapshot.session == "active"
    pauseButton.title = isActive ? text("Pause", "暂停") : text("Resume", "恢复")
    pauseButton.symbolName = isActive ? "pause" : "play"
    previewCaption.stringValue = text("Wallpaper preview", "壁纸预览")
    preview.toolTip = text("Click or press Space to preview wallpaper", "点击或按空格放大预览壁纸")

    quickLookStripButton.caption = text("Quick Look", "预览壁纸")
    quickLookStripButton.compactCaption = text("Preview", "预览")
    quickLookStripButton.toolTip = text("Quick Look wallpaper (Space)", "放大预览壁纸 (空格)")
    quickLookStripButton.hoverMessage = quickLookStripButton.toolTip
    quickLookStripButton.setAccessibilityLabel(text("Quick Look wallpaper", "放大预览壁纸"))

    renameStripButton.caption = text("Rename", "重命名")
    renameStripButton.compactCaption = text("Rename", "重命名")
    renameStripButton.toolTip = text("Rename this theme…", "重命名此主题…")
    renameStripButton.hoverMessage = renameStripButton.toolTip
    renameStripButton.setAccessibilityLabel(text("Rename theme", "重命名主题"))

    exportStripButton.caption = text("Export ZIP", "导出 ZIP")
    exportStripButton.compactCaption = text("Export", "导出")
    exportStripButton.toolTip = text("Export as shareable .zip (⇧⌘E)", "导出为可分享的主题包 .zip (⇧⌘E)")
    exportStripButton.hoverMessage = exportStripButton.toolTip
    exportStripButton.setAccessibilityLabel(text("Export as ZIP", "导出为主题包"))

    revealStripButton.caption = text("Show in Finder", "在访达中显示")
    revealStripButton.compactCaption = text("Finder", "访达")
    revealStripButton.toolTip = text("Show theme folder in Finder (⇧⌘R)", "在访达中显示主题文件夹 (⇧⌘R)")
    revealStripButton.hoverMessage = revealStripButton.toolTip
    revealStripButton.setAccessibilityLabel(text("Show in Finder", "在访达中显示"))

    deleteStripButton.caption = text("Move to Trash", "移到废纸篓")
    deleteStripButton.compactCaption = text("Delete", "删除")
    deleteStripButton.setAccessibilityLabel(text("Move to Trash", "移到废纸篓"))

    let recoverTitle = text("Save Current Theme to Library", "将当前主题保存到主题库")
    emptyRecoverButton.title = recoverTitle
    emptyRecoverButton.toolTip = text("Save the active theme from theme/ into your saved library without reapplying Codex",
                                      "将当前 theme/ 中的主题保存到主题库，不会重新应用或覆盖 Codex")
    noticeRecoverButton.title = recoverTitle
    noticeRecoverButton.toolTip = emptyRecoverButton.toolTip
    emptyOpenFolder.title = text("Open Themes Folder", "打开主题文件夹")
    if hasLegacyOnlyActiveTheme {
      let legacyName = snapshot.themeName.isEmpty ? snapshot.themeID : snapshot.themeName
      emptyIcon.image = NSImage(systemSymbolName: "clock.arrow.circlepath", accessibilityDescription: nil)
      emptyIcon.contentTintColor = .systemOrange
      emptyTitle.stringValue = text("Configured Theme Not in Library", "当前主题尚未收录")
      emptyLabel.stringValue = text(
        "The current configuration refers to “\(legacyName)” (\(snapshot.themeID)), but it is not listed in the saved library.\nCheck its local files before restoring or importing a copy.",
        "当前配置记录了「\(legacyName)」（\(snapshot.themeID)），但已保存主题库中没有对应条目。\n请先检查本地主题文件，再恢复或导入副本。"
      )
    } else {
      emptyIcon.image = NSImage(systemSymbolName: "photo.stack", accessibilityDescription: nil)
      emptyIcon.contentTintColor = .tertiaryLabelColor
      emptyTitle.stringValue = text("No themes yet", "还没有保存的主题")
      emptyLabel.stringValue = text("Import a theme ZIP, drag an image here, or start from New from Image.\nNothing changes in Codex until you apply a theme.",
                                    "导入主题 ZIP、拖入图片或点击从图片新建。\n点击应用之前，Codex 不会发生任何改变。")
    }
    appearanceButton.toolTip = text("Customize wallpaper tint, colors, glass blur & per-area transparency (⌘E)",
                                    "自定义壁纸叠色、文字配色、毛玻璃与各区域透明度 (⌘E)")
    appearanceButton.hoverMessage = appearanceButton.toolTip
    importButton.toolTip = text("Import a theme ZIP without applying it (⌘O)", "导入主题包并保存到库，不自动应用 (⌘O)")
    importButton.hoverMessage = importButton.toolTip
    importImageButton.toolTip = text("Create a saved theme from any image without applying it (⇧⌘N)",
                                     "从任意图片新建并保存主题，不自动应用 (⇧⌘N)")
    importImageButton.hoverMessage = importImageButton.toolTip
    codexButton.toolTip = text("Bring Codex window to front", "打开或切换到 Codex 窗口")
    codexButton.hoverMessage = codexButton.toolTip
    pauseButton.toolTip = isActive
      ? text("Temporarily pause skin in Codex", "暂时暂停 Codex 皮肤效果")
      : text("Resume skin in Codex", "恢复当前配置的 Codex 皮肤")
    pauseButton.hoverMessage = pauseButton.toolTip

    for button in [importButton, importImageButton, emptyRecoverButton, emptyImport, emptyImage,
                   emptyOpenFolder, noticeRecoverButton, applyButton, appearanceButton,
                   pauseButton, codexButton, navLibrary, navGallery, navStudio, navSettings,
                   editorEditInCodexButton, editorApplyButton] {
      button.setAccessibilityLabel(button.title)
    }
    refreshSectionVisibility()
  }

  private func buildCardContextMenu(for themeID: String) -> NSMenu? {
    guard let theme = themes.first(where: { $0.id == themeID }) else { return nil }
    if selectedID != themeID {
      selectedID = themeID
      syncCollectionSelection(scrollToSelected: false)
      refreshSectionVisibility()
      refreshDetail()
      refreshButtons()
      rootView.needsLayout = true
    }

    let menu = NSMenu()
    menu.autoenablesItems = false

    let isApplied = theme.id == verifiedAppliedID
    let applyItem = NSMenuItem(title: isApplied ? text("Reapply Theme", "重新应用主题") : text("Apply Theme", "应用主题"),
                               action: #selector(applyContextTheme(_:)), keyEquivalent: "")
    applyItem.target = self
    applyItem.representedObject = theme.id
    applyItem.isEnabled = !busy
    menu.addItem(applyItem)

    let appearanceItem = NSMenuItem(title: text("Appearance & Profiles", "外观与方案"),
                                    action: #selector(openAppearanceContextTheme(_:)), keyEquivalent: "")
    appearanceItem.target = self
    appearanceItem.representedObject = theme.id
    appearanceItem.isEnabled = !busy
    menu.addItem(appearanceItem)

    if isApplied {
      let codexEditItem = NSMenuItem(title: text("Edit in Codex…", "在 Codex 中点选调试…"),
                                     action: #selector(triggerEditInCodexAction), keyEquivalent: "")
      codexEditItem.target = self
      codexEditItem.isEnabled = !busy
      menu.addItem(codexEditItem)
    }

    let quickLookItem = NSMenuItem(title: text("Quick Look Wallpaper", "放大预览壁纸"),
                                   action: #selector(quickLookContextTheme(_:)), keyEquivalent: "")
    quickLookItem.target = self
    quickLookItem.representedObject = theme.id
    menu.addItem(quickLookItem)

    menu.addItem(.separator())

    let renameItem = NSMenuItem(title: text("Rename…", "重命名…"),
                                action: #selector(renameContextTheme(_:)), keyEquivalent: "")
    renameItem.target = self
    renameItem.representedObject = theme.id
    renameItem.isEnabled = !busy
    menu.addItem(renameItem)

    let exportItem = NSMenuItem(title: text("Export as ZIP…", "导出为主题包 (.zip)…"),
                                action: #selector(exportContextTheme(_:)), keyEquivalent: "")
    exportItem.target = self
    exportItem.representedObject = theme.id
    exportItem.isEnabled = !busy
    menu.addItem(exportItem)

    let others = themes.filter { $0.id != theme.id }
    if !others.isEmpty {
      let copyRoot = NSMenuItem(title: text("Copy Appearance to", "复制外观参数到"), action: nil, keyEquivalent: "")
      let submenu = NSMenu()
      submenu.autoenablesItems = false
      for target in others {
        let item = NSMenuItem(title: target.name, action: #selector(copyAppearanceContextTheme(_:)), keyEquivalent: "")
        item.target = self
        item.representedObject = [theme.id, target.id]
        item.isEnabled = !busy
        submenu.addItem(item)
      }
      copyRoot.submenu = submenu
      menu.addItem(copyRoot)
    }

    let revealItem = NSMenuItem(title: text("Show in Finder", "在访达中显示"),
                                action: #selector(revealContextTheme(_:)), keyEquivalent: "")
    revealItem.target = self
    revealItem.representedObject = theme.id
    menu.addItem(revealItem)

    if let sourceURL = theme.sourceURL {
      let sourceItem = NSMenuItem(title: text("View on DreamSkin.cc ↗", "在 DreamSkin.cc 查看 ↗"),
                                  action: #selector(openSourceContextURL(_:)), keyEquivalent: "")
      sourceItem.target = self
      sourceItem.representedObject = sourceURL
      menu.addItem(sourceItem)
    }

    menu.addItem(.separator())

    let deletable = canDelete(themeID: theme.id)
    let delTitle = deletable
      ? text("Move to Trash…", "移到废纸篓…")
      : text("Move to Trash… (Switch theme first)", "移到废纸篓…（请先切换主题）")
    let delItem = NSMenuItem(title: delTitle, action: #selector(deleteContextTheme(_:)), keyEquivalent: "")
    delItem.target = self
    delItem.representedObject = theme.id
    delItem.isEnabled = deletable
    menu.addItem(delItem)

    return menu
  }

  private func updateStatus() {
    let dotColor: NSColor
    let ink: NSColor
    var activeName: String?
    if busy {
      status.stringValue = text("Working…", "正在处理…")
      dotColor = .secondaryLabelColor
      ink = .secondaryLabelColor
    } else if snapshot.operation == "failed" {
      status.stringValue = text("Operation failed", "操作失败")
      dotColor = .systemRed
      ink = NativeStyle.redInk
    } else if !snapshot.codexRunning {
      status.stringValue = text("Codex not running", "Codex 未启动")
      dotColor = .tertiaryLabelColor
      ink = .secondaryLabelColor
    } else if snapshot.session == "paused" || snapshot.session == "off" {
      status.stringValue = text("Theme paused", "主题已暂停")
      activeName = themes.first { $0.id == snapshot.themeID }?.name
        ?? (snapshot.themeName.isEmpty ? nil : snapshot.themeName)
      dotColor = .systemOrange
      ink = NativeStyle.orangeInk
    } else if let id = verifiedAppliedID {
      status.stringValue = text("Applied in Codex", "Codex 已应用")
      activeName = themes.first { $0.id == id }?.name ?? snapshot.appliedThemeName
      dotColor = .systemGreen
      ink = .labelColor
    } else if snapshot.session == "stale" || (snapshot.session == "unknown" && !snapshot.themeID.isEmpty) {
      status.stringValue = text("Theme needs repair", "主题需要修复")
      activeName = themes.first { $0.id == snapshot.themeID }?.name
        ?? (snapshot.themeName.isEmpty ? nil : snapshot.themeName)
      dotColor = .systemOrange
      ink = NativeStyle.orangeInk
    } else {
      status.stringValue = text("Codex disconnected", "尚未连接 Codex")
      dotColor = .tertiaryLabelColor
      ink = .secondaryLabelColor
    }
    status.textColor = ink
    status.toolTip = activeName.map { "\(status.stringValue) · \($0)" } ?? status.stringValue
    if let activeName, !activeName.isEmpty {
      statusThemeLabel.stringValue = activeName
      statusThemeLabel.toolTip = activeName
      statusThemeLabel.isHidden = false
    } else {
      statusThemeLabel.stringValue = ""
      statusThemeLabel.isHidden = true
    }
    sessionDot.color = dotColor
    sessionDot.isHidden = busy
    progress.isHidden = !busy
    if busy { progress.startAnimation(nil) } else { progress.stopAnimation(nil) }
  }

  private func activeAppearanceProfileSummary(for themeID: String) -> String? {
    guard let host = appearanceHost else { return nil }
    let data = host.loadAppearance(for: themeID)
    if let profile = data.selectedProfile, !profile.isEmpty {
      return text("Profile: \(profile)", "方案：\(profile)")
    }
    if let preset = data.current.presetKey, !preset.isEmpty {
      let names: [String: (String, String)] = [
        "author": ("Author's preset", "作者自用"),
        "hacker-green": ("Hacker Green", "黑客绿"),
        "heavy-frost": ("Heavy frost", "重磨砂"),
        "night-glaze": ("Night glaze", "暗夜釉色"),
        "readability-first": ("Readability first", "可读优先"),
        "true-color": ("True color", "原色直出"),
        "purple-mood": ("Purple Mood", "紫色心情")
      ]
      let label = names[preset].map { chinese ? $0.1 : $0.0 } ?? preset
      return text("Preset: \(label)", "预设：\(label)")
    }
    if data.current != ThemeAppearanceValues() {
      return text("Custom appearance", "已自定义外观")
    }
    return nil
  }

  private func refreshDetail() {
    let hasTheme = selected != nil
    for view in [nameLabel, stateLabel, metadataLabel, dockInnerDivider, actionToolStrip,
                 appearanceButton, applyButton] {
      view.isHidden = !hasTheme
    }
    guard let theme = selected else {
      nameLabel.stringValue = ""
      stateLabel.stringValue = ""
      stateDot.isHidden = true
      rawMetadata = ""
      shortMetadata = ""
      metadataLabel.stringValue = ""
      sourceLinkButton.isHidden = true
      preview.image = nil
      previewArtworkImage = nil
      previewThemeID = nil
      previewMessage.isHidden = true
      return
    }
    nameLabel.stringValue = theme.name
    nameLabel.toolTip = theme.name
    if theme.id == verifiedAppliedID {
      stateLabel.stringValue = text("Applied in Codex", "Codex 已应用")
      stateLabel.textColor = NativeStyle.greenInk
      stateDot.color = .systemGreen
      stateDot.isHidden = false
    } else if theme.id == snapshot.themeID {
      stateLabel.stringValue = text("Configured · Not confirmed in Codex", "已配置 · 尚未确认生效")
      stateLabel.textColor = NativeStyle.indigoInk
      stateDot.color = .systemIndigo
      stateDot.isHidden = false
    } else {
      stateLabel.stringValue = text("Not applied", "尚未应用")
      stateLabel.textColor = .secondaryLabelColor
      stateDot.isHidden = true
    }
    stateLabel.toolTip = stateLabel.stringValue
    metadataLabel.toolTip = text("Library directory: ", "主题目录：") + theme.id

    if theme.sourceURL != nil {
      sourceLinkButton.title = theme.author.map { "by \($0) ↗" } ?? "DreamSkin.cc ↗"
      sourceLinkButton.isHidden = false
    } else {
      sourceLinkButton.isHidden = true
    }

    let profileSummary = activeAppearanceProfileSummary(for: theme.id)
    func applyMeta(width w: Int, height h: Int, filename: String, profile: String?) {
      var shortParts: [String] = []
      if let profile { shortParts.append(profile) }
      shortParts.append("\(w)×\(h)")
      shortMetadata = shortParts.joined(separator: " · ")
      rawMetadata = "\(shortMetadata) · \(filename)"
      metadataLabel.stringValue = rawMetadata
      metadataLabel.toolTip = "\(filename)  ·  " + text("Library directory: ", "主题目录：") + theme.id
    }

    if previewThemeID == theme.id {
      if let meta = artworkMetaCache[theme.id] {
        applyMeta(width: meta.width, height: meta.height, filename: meta.filename, profile: profileSummary)
      }
      return
    }

    previewThemeID = theme.id
    preview.setAccessibilityLabel(text("Wallpaper preview: ", "壁纸预览：") + theme.name)
    if let cached = artworkImageCache.object(forKey: theme.id as NSString),
       let meta = artworkMetaCache[theme.id] {
      previewArtworkImage = cached
      preview.image = cached
      preview.needsDisplay = true
      previewMessage.isHidden = true
      quickLookStripButton.isEnabled = true
      applyMeta(width: meta.width, height: meta.height, filename: meta.filename, profile: profileSummary)
      return
    }

    rawMetadata = ""
    shortMetadata = ""
    metadataLabel.stringValue = ""
    preview.image = nil
    previewArtworkImage = nil
    previewMessage.stringValue = text("Loading preview…", "正在载入预览…")
    previewMessage.isHidden = true
    quickLookStripButton.isEnabled = true
    loadArtwork(theme.id) { [weak self] artwork in
      guard let self, self.selectedID == theme.id else { return }
      self.previewArtworkImage = artwork?.image
      self.preview.image = artwork?.image
      self.preview.needsDisplay = true
      self.previewMessage.isHidden = artwork != nil
      self.quickLookStripButton.isEnabled = artwork != nil
      self.previewMessage.stringValue = self.text("Wallpaper unavailable. Reimport to restore the image.",
                                                  "壁纸不可用，请重新导入以恢复图片。")
      if let artwork {
        let summary = self.activeAppearanceProfileSummary(for: theme.id)
        var shortParts: [String] = []
        if let summary { shortParts.append(summary) }
        shortParts.append("\(artwork.width)×\(artwork.height)")
        self.shortMetadata = shortParts.joined(separator: " · ")
        self.rawMetadata = "\(self.shortMetadata) · \(artwork.filename)"
        self.metadataLabel.stringValue = self.rawMetadata
        self.metadataLabel.toolTip = "\(artwork.filename)  ·  " + self.text("Library directory: ", "主题目录：") + theme.id
      } else {
        self.rawMetadata = ""
        self.shortMetadata = ""
        self.metadataLabel.stringValue = ""
      }
      self.rootView.needsLayout = true
    }
  }

  private func refreshButtons() {
    for button in [importButton, importImageButton, emptyRecoverButton, noticeRecoverButton, emptyImport, emptyImage] {
      button.isEnabled = !busy
    }
    let hasSelected = selected != nil
    let applied = selectedID != nil && selectedID == verifiedAppliedID
    let needsRepair = selectedID == snapshot.themeID && (snapshot.session == "stale" || snapshot.session == "unknown")
    applyButton.isEnabled = !busy && hasSelected
    applyButton.title = needsRepair ? text("Repair & Apply", "修复并应用")
      : applied ? text("Reapply", "重新应用") : text("Apply Theme", "应用主题")
    applyButton.kind = applied ? .secondary : .primary
    appearanceButton.isEnabled = !busy && hasSelected
    appearanceButton.kind = applied ? .primary : .secondary

    quickLookStripButton.isEnabled = hasSelected && previewMessage.isHidden
    renameStripButton.isEnabled = !busy && hasSelected
    exportStripButton.isEnabled = !busy && hasSelected
    revealStripButton.isEnabled = hasSelected
    let deletable = selected.map { canDelete(themeID: $0.id) } ?? false
    deleteStripButton.isEnabled = deletable
    deleteStripButton.toolTip = deletable
      ? text("Move to Trash… (⌘⌫)", "移到废纸篓… (⌘⌫)")
      : text("Active/configured theme cannot be deleted · Switch theme first", "当前已应用或已配置主题不能删除 · 请先切换其他主题")
    deleteStripButton.hoverMessage = deleteStripButton.toolTip
    quickLookStripButton.hoverMessage = quickLookStripButton.isEnabled
      ? text("Quick Look wallpaper (Space)", "放大预览壁纸 (空格)")
      : text("Wallpaper unavailable · Reimport to restore", "壁纸不可用 · 请重新导入以恢复")
    applyButton.toolTip = applied
      ? text("Reapply this theme to Codex (⌘↩)", "重新应用此主题到 Codex (⌘↩)")
      : text("Apply this theme to Codex (⌘↩)", "将此主题应用到 Codex (⌘↩)")
    applyButton.hoverMessage = applyButton.toolTip

    pauseButton.isEnabled = !busy && (snapshot.session == "active" || !snapshot.themeID.isEmpty)
    codexButton.isEnabled = !busy
    for button in [applyButton, appearanceButton, pauseButton] { button.setAccessibilityLabel(button.title) }
    rootView.needsLayout = true
  }

  func controlTextDidChange(_ obj: Notification) {
    guard let field = obj.object as? NSSearchField, field === searchField else { return }
    searchQuery = field.stringValue
    applyFilter()
    updatingSelection = true
    collection.reloadData()
    syncCollectionSelection(scrollToSelected: false)
    updatingSelection = false
    refreshSectionVisibility()
    rootView.needsLayout = true
  }

  func collectionView(_ collectionView: NSCollectionView, numberOfItemsInSection section: Int) -> Int {
    filteredThemes.count
  }

  func collectionView(_ collectionView: NSCollectionView, itemForRepresentedObjectAt indexPath: IndexPath) -> NSCollectionViewItem {
    let item = collectionView.makeItem(withIdentifier: NSUserInterfaceItemIdentifier("theme"), for: indexPath)
    guard let card = item.view as? ThemeCardView else { return item }
    let theme = filteredThemes[indexPath.item]
    card.themeID = theme.id
    card.name.stringValue = theme.name
    card.name.toolTip = theme.name
    if let author = theme.author, !author.isEmpty {
      card.authorLabel.stringValue = text("by \(author)", "作者：\(author)")
      card.authorLabel.isHidden = false
    } else {
      card.authorLabel.stringValue = ""
      card.authorLabel.isHidden = true
    }
    let cachedImg = artworkImageCache.object(forKey: theme.id as NSString)
    card.artwork.image = cachedImg
    card.missingLabel.isHidden = true
    card.selected = theme.id == selectedID
    let cardApplied = theme.id == verifiedAppliedID
    card.hoverActionsEnabled = !busy
    card.hoverPreviewButton.title = text("Preview", "预览")
    card.hoverPrimaryButton.title = cardApplied ? text("Appearance", "外观") : text("Apply", "应用")
    card.hoverPrimaryButton.symbolName = cardApplied ? "slider.horizontal.3" : "checkmark"
    card.contextMenuProvider = { [weak self] id in self?.buildCardContextMenu(for: id) }
    card.onDoubleClick = { [weak self] id in
      guard let self, let target = self.themes.first(where: { $0.id == id }) else { return }
      self.showQuickLook(for: target)
    }
    card.onQuickLook = { [weak self] id in
      guard let self, let target = self.themes.first(where: { $0.id == id }) else { return }
      self.showQuickLook(for: target)
    }
    card.onQuickPrimary = { [weak self] id in
      guard let self, !self.busy else { return }
      if id == self.verifiedAppliedID {
        self.openAppearance(for: id)
      } else {
        self.onAction(.apply(id))
      }
    }
    card.setAccessibilityIdentifier("theme-library.theme.\(theme.id)")
    card.setAccessibilityLabel(theme.name)
    if theme.id == verifiedAppliedID {
      card.badge.label.stringValue = text("Applied", "已应用")
      card.badge.dotColor = .systemGreen
      card.badge.isHidden = false
    } else if theme.id == snapshot.themeID {
      card.badge.label.stringValue = text("Configured", "已配置")
      card.badge.dotColor = .systemIndigo
      card.badge.isHidden = false
    } else {
      card.badge.label.stringValue = ""
      card.badge.isHidden = true
    }
    card.needsLayout = true
    if cachedImg == nil {
      let expectedGeneration = generation
      loadArtwork(theme.id) { [weak self, weak card] artwork in
        guard let self, let card, card.themeID == theme.id, self.generation == expectedGeneration else { return }
        card.artwork.image = artwork?.image
        card.artwork.needsDisplay = true
        card.missingLabel.stringValue = self.text("Wallpaper unavailable", "壁纸不可用")
        card.missingLabel.isHidden = artwork != nil
      }
    }
    return item
  }

  func collectionView(_ collectionView: NSCollectionView, didSelectItemsAt indexPaths: Set<IndexPath>) {
    guard !updatingSelection, let index = indexPaths.first?.item, filteredThemes.indices.contains(index) else { return }
    selectedID = filteredThemes[index].id
    refreshSectionVisibility()
    refreshDetail()
    refreshButtons()
    rootView.needsLayout = true
  }

  func collectionView(_ collectionView: NSCollectionView, didDeselectItemsAt indexPaths: Set<IndexPath>) {
    guard !updatingSelection, collectionView.selectionIndexPaths.isEmpty else { return }
    selectedID = nil
    refreshSectionVisibility()
    refreshDetail()
    refreshButtons()
    rootView.needsLayout = true
  }

  func windowDidResize(_ notification: Notification) { dismissHoverTip(); rootView.needsLayout = true }

  func windowShouldClose(_ sender: NSWindow) -> Bool {
    if case .themeAppearance = activeView, appearanceView.hasUnsavedChanges {
      guardLeaveAppearance { [weak self] in
        self?.endAppearanceSessionIfNeeded()
        self?.window?.performClose(nil)
      }
      return false
    }
    endAppearanceSessionIfNeeded()
    return true
  }

  func windowWillClose(_ notification: Notification) {
    endAppearanceSessionIfNeeded()
    activeView = .themes
    refreshSectionVisibility()
  }

  private func guardLeaveAppearance(then proceed: @escaping () -> Void) {
    guardUnsavedAppearanceDraft(then: proceed)
  }

  private func guardUnsavedAppearanceDraft(
    title: String? = nil,
    informative: String? = nil,
    saveButtonTitle: String? = nil,
    discardButtonTitle: String? = nil,
    then proceed: @escaping () -> Void,
    onCancel: (() -> Void)? = nil
  ) {
    guard case .themeAppearance = activeView, appearanceView.hasUnsavedChanges else {
      proceed()
      return
    }
    let name = appearanceView.activeThemeDisplayName
    let alert = NSAlert()
    alert.alertStyle = .warning
    alert.messageText = title ?? text("Save appearance changes for “\(name)”?", "保存「\(name)」的外观修改？")
    alert.informativeText = informative ?? text(
      "If you continue without saving, unsaved sliders will be discarded and live preview reverted.",
      "如果不保存继续，当前未保存的参数将被丢弃，实时预览也会恢复原状。"
    )
    alert.addButton(withTitle: saveButtonTitle ?? text("Save", "保存"))
    alert.addButton(withTitle: discardButtonTitle ?? text("Discard Changes", "放弃修改"))
    alert.addButton(withTitle: text("Cancel", "取消"))
    alert.buttons[1].hasDestructiveAction = true
    let handle: (NSApplication.ModalResponse) -> Void = { [weak self] response in
      guard let self else { onCancel?(); return }
      if response == .alertFirstButtonReturn {
        if self.appearanceView.commitSaveIfValid() {
          proceed()
        } else {
          onCancel?()
        }
      } else if response == .alertSecondButtonReturn {
        let rolledBack = self.appearanceView.revertLivePreviewAndDiscard()
        if !rolledBack {
          self.noticeBanner.isError = true
          self.noticeLabel.stringValue = self.text(
            "Local draft discarded, but live Codex preview could not be reverted.",
            "已放弃本地草稿，但未能同步恢复 Codex 实时预览。"
          )
          self.noticeLabel.textColor = NativeStyle.orangeInk
          self.noticeLabel.isHidden = false
          self.noticeBanner.isHidden = false
        }
        proceed()
      } else {
        onCancel?()
      }
    }
    if let presenter = confirmSheetPresenter {
      presenter(alert, handle)
    } else if let window {
      alert.beginSheetModal(for: window, completionHandler: handle)
    } else {
      handle(alert.runModal())
    }
  }

  private func exportThemeWithDraftGuard(id: String) {
    guard !busy else { return }
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: text("Save appearance changes before exporting “\(name)”?", "导出「\(name)」前是否保存外观修改？"),
      informative: text("Exported ZIP packages only include saved appearance settings. Save to include your edits, or discard to export the last saved version.",
                        "导出的主题包仅包含已保存的外观参数。选择「保存并导出」可带上最新调整，或选择「放弃并导出」以导出上次保存的版本。"),
      saveButtonTitle: text("Save & Export", "保存并导出"),
      discardButtonTitle: text("Discard & Export", "放弃并导出"),
      then: { [weak self] in self?.onAction(.exportZIP(id)) }
    )
  }

  private func promptRename(for theme: SavedThemeOption, message: String? = nil, initial: String? = nil) {
    let alert = NSAlert()
    alert.messageText = text("Rename Theme", "重命名主题")
    alert.informativeText = message ?? text("Update the display name for “\(theme.name)”.", "修改「\(theme.name)」的显示名称。")
    alert.addButton(withTitle: text("Rename", "重命名"))
    alert.addButton(withTitle: text("Cancel", "取消"))
    let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
    field.stringValue = initial ?? theme.name
    alert.accessoryView = field
    alert.window.initialFirstResponder = field
    let handle: (NSApplication.ModalResponse) -> Void = { [weak self] response in
      guard let self, response == .alertFirstButtonReturn else { return }
      alert.window.makeFirstResponder(nil)
      guard let newName = SavedThemeOption.validatedDisplayText(field.stringValue, maximum: 80) else {
        self.promptRename(for: theme,
                          message: self.text("Enter 1–80 valid characters.", "请输入 1–80 个有效字符。"),
                          initial: field.stringValue)
        return
      }
      if newName != theme.name { self.onAction(.rename(theme.id, newName)) }
    }
    if let window {
      alert.beginSheetModal(for: window, completionHandler: handle)
    } else {
      handle(alert.runModal())
    }
  }

  private struct LoadedArtwork {
    let image: NSImage
    let width: Int
    let height: Int
    let filename: String
  }

  private func loadArtwork(_ id: String, completion: @escaping @MainActor (LoadedArtwork?) -> Void) {
    if let cached = artworkImageCache.object(forKey: id as NSString),
       let meta = artworkMetaCache[id] {
      completion(LoadedArtwork(image: cached, width: meta.width, height: meta.height, filename: meta.filename))
      return
    }
    let loader = artworkLoader
    artworkQueue.async { [weak self] in
      let artwork = loader.artwork(for: id)
      DispatchQueue.main.async {
        guard let self else { return }
        if let artwork {
          let image = NSImage(cgImage: artwork.image, size: .zero)
          self.artworkImageCache.setObject(image, forKey: id as NSString)
          self.artworkMetaCache[id] = (artwork.pixelWidth, artwork.pixelHeight, artwork.filename)
          completion(LoadedArtwork(image: image, width: artwork.pixelWidth,
                                   height: artwork.pixelHeight, filename: artwork.filename))
        } else {
          completion(nil)
        }
      }
    }
  }

  private func handleHoverTip(anchor: NSView, text: String?) {
    tipTimer?.invalidate()
    tipTimer = nil
    guard let text, !text.isEmpty, quickLookOverlay.isHidden else {
      floatingTip.dismiss()
      return
    }
    tipTimer = Timer.scheduledTimer(withTimeInterval: 0.12, repeats: false) { [weak self, weak anchor] _ in
      Task { @MainActor [weak self, weak anchor] in
        guard let self, let anchor, self.quickLookOverlay.isHidden else { return }
        self.floatingTip.present(text: text, anchor: anchor, in: self.rootView)
      }
    }
  }

  private func dismissHoverTip() {
    tipTimer?.invalidate()
    tipTimer = nil
    floatingTip.dismiss()
  }

  private func bind(_ button: NSButton, action: Action) {
    button.target = self
    button.action = #selector(performAction(_:))
    commands[button] = action
  }

  private func switchToThemesUnchecked() {
    dismissHoverTip()
    suspendedAppearanceThemeID = nil
    endAppearanceSessionIfNeeded()
    activeView = .themes
    dismissQuickLook()
    refreshSectionVisibility()
    refreshDetail()
    refreshButtons()
    rootView.needsLayout = true
    window?.makeFirstResponder(collection)
  }

  @objc private func showThemesSection() {
    guardLeaveAppearance { [weak self] in
      self?.switchToThemesUnchecked()
    }
  }

  @objc private func showGuideFromSidebar() {
    showGuideSection()
  }

  @objc private func openContextAppearanceFromSidebar() {
    guard !busy else { return }
    if let resumedID = suspendedAppearanceThemeID {
      suspendedAppearanceThemeID = nil
      activeView = .themeAppearance(resumedID)
      refreshSectionVisibility()
      rootView.needsLayout = true
      return
    }
    guard let target = contextAppearanceTheme else { return }
    openAppearance(for: target.id)
  }

  private func refreshSidebarUtilityStrip() {
    let ver = settingsState.version.isEmpty ? "" : "v\(settingsState.version)"
    sidebarVersionLabel.stringValue = ver
    let hasReady = !settingsState.readyUpdateVersion.isEmpty
    let hasUpdate = !settingsState.availableUpdate.isEmpty
    if hasReady {
      sidebarUpdateButton.title = text("Restart", "重启更新")
      sidebarUpdateButton.contentTintColor = .systemGreen
    } else if settingsState.updateVerifying {
      sidebarUpdateButton.title = text("Verifying…", "校验中…")
      sidebarUpdateButton.contentTintColor = .controlAccentColor
    } else if let progress = settingsState.updateDownloadProgress {
      let pct = Int((progress * 100).rounded())
      sidebarUpdateButton.title = text("Downloading \(pct)%", "下载 \(pct)%")
      sidebarUpdateButton.contentTintColor = .controlAccentColor
    } else if settingsState.checkingUpdates {
      sidebarUpdateButton.title = text("Checking…", "检查中…")
      sidebarUpdateButton.contentTintColor = .tertiaryLabelColor
    } else if hasUpdate {
      sidebarUpdateButton.title = text("Update \(settingsState.availableUpdate)", "更新 \(settingsState.availableUpdate)")
      sidebarUpdateButton.contentTintColor = .controlAccentColor
    } else {
      sidebarUpdateButton.title = text("Updates", "检查更新")
      sidebarUpdateButton.contentTintColor = .secondaryLabelColor
    }
    sidebarUpdateButton.isEnabled = !settingsState.busy
      && !settingsState.checkingUpdates
      && settingsState.updateDownloadProgress == nil
      && !settingsState.updateVerifying
    sidebarUpdateButton.toolTip = hasReady
      ? text("\(settingsState.readyUpdateVersion) downloaded & verified — click to restart and install",
             "\(settingsState.readyUpdateVersion) 已后台下载并校验通过，点击重启即可更新")
      : (hasUpdate
        ? text("Update available: \(settingsState.availableUpdate)", "发现新版本：\(settingsState.availableUpdate)")
        : text("Check for Dream Skin updates", "检查 Dream Skin 最新版本"))

    let symbol: String
    switch settingsState.clientAppearance {
    case "light": symbol = "sun.max.fill"
    case "dark": symbol = "moon.fill"
    default: symbol = "circle.lefthalf.filled"
    }
    let cfg = NSImage.SymbolConfiguration(pointSize: 12.5, weight: .medium)
    sidebarAppearanceButton.image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)?
      .withSymbolConfiguration(cfg)
    sidebarAppearanceButton.contentTintColor = settingsState.autoSwitchAppearance ? .controlAccentColor : .secondaryLabelColor
    sidebarAppearanceButton.toolTip = text(
      "Light / Dark appearance & automatic theme switching",
      "切换客户端浅色 / 深色与主题深浅自动切换"
    )
    sidebarAppearanceButton.setAccessibilityLabel(text("Light and Dark Appearance", "浅色与深色切换"))
    rootView.needsLayout = true
  }

  @objc private func sidebarCheckUpdatesClicked() {
    if !settingsState.readyUpdateVersion.isEmpty {
      onSettingsAction?(.installReadyUpdate)
    } else {
      onSettingsAction?(.checkUpdates)
    }
  }

  @objc private func sidebarAppearanceIconClicked() {
    let menu = NSMenu()
    menu.autoenablesItems = false

    let appHeader = NSMenuItem(title: text("App Appearance", "客户端外观"), action: nil, keyEquivalent: "")
    appHeader.isEnabled = false
    menu.addItem(appHeader)

    for (title, val) in [
      (text("Follow System", "跟随系统"), "system"),
      (text("Light", "浅色模式"), "light"),
      (text("Dark", "深色模式"), "dark")
    ] {
      let item = NSMenuItem(title: title, action: #selector(pickClientAppearanceFromMenu(_:)), keyEquivalent: "")
      item.target = self
      item.representedObject = val
      item.state = settingsState.clientAppearance == val ? .on : .off
      menu.addItem(item)
    }

    menu.addItem(.separator())

    let autoItem = NSMenuItem(
      title: text("Auto-Switch Theme with macOS Light / Dark", "跟随系统深浅自动切换主题"),
      action: #selector(toggleAutoSwitchFromMenu),
      keyEquivalent: ""
    )
    autoItem.target = self
    autoItem.state = settingsState.autoSwitchAppearance ? .on : .off
    menu.addItem(autoItem)

    func themeSubmenu(selectedID: String, action: Selector) -> NSMenu {
      let sub = NSMenu()
      let keep = NSMenuItem(title: text("Keep current", "保持当前"), action: action, keyEquivalent: "")
      keep.target = self
      keep.representedObject = ""
      keep.state = selectedID.isEmpty ? .on : .off
      sub.addItem(keep)
      if !settingsState.themes.isEmpty { sub.addItem(.separator()) }
      for choice in settingsState.themes {
        let it = NSMenuItem(title: choice.name, action: action, keyEquivalent: "")
        it.target = self
        it.representedObject = choice.id
        it.state = selectedID == choice.id ? .on : .off
        sub.addItem(it)
      }
      return sub
    }

    let lightItem = NSMenuItem(title: text("Light Mode Theme", "浅色主题"), action: nil, keyEquivalent: "")
    lightItem.submenu = themeSubmenu(selectedID: settingsState.lightThemeID, action: #selector(pickLightThemeFromMenu(_:)))
    lightItem.isEnabled = !settingsState.themes.isEmpty
    menu.addItem(lightItem)

    let darkItem = NSMenuItem(title: text("Dark Mode Theme", "深色主题"), action: nil, keyEquivalent: "")
    darkItem.submenu = themeSubmenu(selectedID: settingsState.darkThemeID, action: #selector(pickDarkThemeFromMenu(_:)))
    darkItem.isEnabled = !settingsState.themes.isEmpty
    menu.addItem(darkItem)

    let anchor = NSPoint(x: 0, y: sidebarAppearanceButton.bounds.height + 4)
    menu.popUp(positioning: nil, at: anchor, in: sidebarAppearanceButton)
  }

  @objc private func pickClientAppearanceFromMenu(_ sender: NSMenuItem) {
    if let val = sender.representedObject as? String { onSettingsAction?(.clientAppearance(val)) }
  }

  @objc private func toggleAutoSwitchFromMenu() {
    onSettingsAction?(.toggleAutoSwitchAppearance)
  }

  @objc private func pickLightThemeFromMenu(_ sender: NSMenuItem) {
    if let id = sender.representedObject as? String { onSettingsAction?(.setLightTheme(id)) }
  }

  @objc private func pickDarkThemeFromMenu(_ sender: NSMenuItem) {
    if let id = sender.representedObject as? String { onSettingsAction?(.setDarkTheme(id)) }
  }

  @objc private func applyEditingThemeAction() {
    guard !busy, case .themeAppearance(let id) = activeView else { return }
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: text("Save appearance changes before applying “\(name)”?", "应用「\(name)」前是否保存外观修改？"),
      informative: text("Save your edits before applying, or discard them to apply the last saved appearance.",
                        "应用主题前请先决定是否保存当前未保存的外观修改。"),
      saveButtonTitle: text("Save & Apply", "保存并应用"),
      discardButtonTitle: text("Discard & Apply", "放弃并应用"),
      then: { [weak self] in self?.onAction(.apply(id)) }
    )
  }

  @objc private func clearSearch() {
    searchQuery = ""
    searchField.stringValue = ""
    applyFilter()
    updatingSelection = true
    collection.reloadData()
    syncCollectionSelection(scrollToSelected: false)
    updatingSelection = false
    refreshSectionVisibility()
    rootView.needsLayout = true
  }

  @objc private func openAppearanceForSelectedAction() {
    refreshButtons()
    guard appearanceButton.isEnabled, let selected else { return }
    openAppearance(for: selected.id)
  }

  @objc private func openQuickLookAction() { openQuickLookForSelected() }

  @objc private func openSelectedThemeSource() {
    guard let url = selected?.sourceURL else { return }
    onAction(.openThemeSource(url))
  }

  @objc private func triggerEditInCodexAction() {
    guard !busy else { return }
    // When already editing the active applied theme inline, start lightweight Codex picking
    // directly without leaving the session or prompting to discard unsaved drafts.
    if case .themeAppearance(let editID) = activeView,
       editID == verifiedAppliedID,
       appearanceView.canStartInlinePartPicking {
      appearanceView.triggerPartPicking()
      return
    }
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: text("Save appearance changes before editing in Codex?", "进入 Codex 点选调试前是否保存外观修改？"),
      informative: text("Save or discard your unsaved edits for “\(name)” before starting an in-Codex picking session.",
                        "开始 Codex 窗口内点选调试前，请先保存或放弃「\(name)」未保存的修改。"),
      saveButtonTitle: text("Save & Continue", "保存并继续"),
      discardButtonTitle: text("Discard & Continue", "放弃并继续"),
      then: { [weak self] in self?.onAction(.editInCodex) }
    )
  }

  @objc private func renameSelectedAction() {
    guard !busy, let selected else { return }
    promptRename(for: selected)
  }

  @objc private func exportSelectedAction() {
    guard !busy else { return }
    let targetID: String?
    if case .themeAppearance(let editID) = activeView {
      targetID = editID
    } else {
      targetID = selected?.id
    }
    guard let id = targetID else { return }
    exportThemeWithDraftGuard(id: id)
  }

  @objc private func revealSelectedAction() {
    guard let selected else { return }
    onAction(.revealInFinder(selected.id))
  }

  @objc private func applyContextTheme(_ sender: NSMenuItem) {
    guard !busy, let id = sender.representedObject as? String else { return }
    onAction(.apply(id))
  }

  @objc private func openAppearanceContextTheme(_ sender: NSMenuItem) {
    guard !busy, let id = sender.representedObject as? String else { return }
    openAppearance(for: id)
  }

  @objc private func quickLookContextTheme(_ sender: NSMenuItem) {
    guard let id = sender.representedObject as? String,
          let theme = themes.first(where: { $0.id == id }) else { return }
    showQuickLook(for: theme)
  }

  @objc private func renameContextTheme(_ sender: NSMenuItem) {
    guard !busy, let id = sender.representedObject as? String,
          let theme = themes.first(where: { $0.id == id }) else { return }
    promptRename(for: theme)
  }

  @objc private func exportContextTheme(_ sender: NSMenuItem) {
    guard !busy, let id = sender.representedObject as? String else { return }
    onAction(.exportZIP(id))
  }

  @objc private func copyAppearanceContextTheme(_ sender: NSMenuItem) {
    guard !busy, let pair = sender.representedObject as? [String], pair.count == 2 else { return }
    let sourceID = pair[0], targetID = pair[1]
    let sourceName = themes.first(where: { $0.id == sourceID })?.name ?? sourceID
    let targetName = themes.first(where: { $0.id == targetID })?.name ?? targetID
    let alert = NSAlert()
    alert.alertStyle = .warning
    alert.messageText = text("Replace appearance settings for “\(targetName)”?", "覆盖「\(targetName)」的外观设置？")
    alert.informativeText = text("This overwrites “\(targetName)”’s current appearance with “\(sourceName)”’s saved settings. Target named profiles stay intact.",
                                 "将使用「\(sourceName)」已保存的外观参数覆盖「\(targetName)」的当前外观设置（不会删除目标的自定义方案列表）。")
    alert.addButton(withTitle: text("Cancel", "取消"))
    alert.addButton(withTitle: text("Replace Appearance", "覆盖目标外观"))
    alert.buttons[1].hasDestructiveAction = true
    let handle: (NSApplication.ModalResponse) -> Void = { [weak self] response in
      guard let self, response == .alertSecondButtonReturn else { return }
      let data = self.appearanceHost?.loadAppearance(for: sourceID) ?? self.fallbackAppearanceData(for: sourceID)
      do {
        if let host = self.appearanceHost {
          try host.copyAppearance(from: sourceID, values: data.current, to: targetID)
        } else {
          var target = self.fallbackAppearanceData(for: targetID)
          target.current = data.current
          target.selectedProfile = nil
          self.fallbackAppearanceStore[targetID] = target
        }
        self.noticeBanner.isError = false
        self.noticeLabel.stringValue = self.text("Copied appearance settings to “\(targetName)”.", "已将外观参数复制到「\(targetName)」。")
        self.noticeLabel.textColor = .secondaryLabelColor
        self.noticeLabel.isHidden = false
        self.noticeBanner.isHidden = false
        self.rootView.needsLayout = true
      } catch {
        self.noticeBanner.isError = true
        self.noticeLabel.stringValue = self.text("Could not copy appearance settings.", "无法复制外观参数。")
        self.noticeLabel.textColor = NativeStyle.redInk
        self.noticeLabel.isHidden = false
        self.noticeBanner.isHidden = false
        self.rootView.needsLayout = true
      }
    }
    if let presenter = confirmSheetPresenter {
      presenter(alert, handle)
    } else if let window {
      alert.beginSheetModal(for: window, completionHandler: handle)
    } else {
      handle(alert.runModal())
    }
  }

  @objc private func revealContextTheme(_ sender: NSMenuItem) {
    guard let id = sender.representedObject as? String else { return }
    onAction(.revealInFinder(id))
  }

  @objc private func openSourceContextURL(_ sender: NSMenuItem) {
    guard let url = sender.representedObject as? URL else { return }
    onAction(.openThemeSource(url))
  }

  @objc private func deleteContextTheme(_ sender: NSMenuItem) {
    guard let id = sender.representedObject as? String, canDelete(themeID: id) else { return }
    onAction(.delete(id))
  }

  @objc private func openSettings() { onAction(.settings) }

  @objc private func performAction(_ sender: NSButton) {
    refreshButtons()
    guard sender.isEnabled, let action = commands[sender] else { return }
    onAction(action)
  }
  @objc private func applySelected() {
    guard !busy else { return }
    let targetID: String?
    if case .themeAppearance(let editID) = activeView {
      targetID = editID
    } else {
      targetID = selected?.id
    }
    guard let id = targetID else { return }
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: text("Save appearance changes before applying theme?", "应用主题前是否保存外观修改？"),
      informative: text("Save or discard your unsaved edits for “\(name)” before applying.",
                        "应用主题前请先保存或放弃「\(name)」未保存的外观修改。"),
      saveButtonTitle: text("Save & Apply", "保存并应用"),
      discardButtonTitle: text("Discard & Apply", "放弃并应用"),
      then: { [weak self] in self?.onAction(.apply(id)) }
    )
  }
  @objc private func deleteSelected() {
    guard activeView == .themes else { return }
    refreshButtons()
    guard let selected, canDelete(themeID: selected.id) else { return }
    onAction(.delete(selected.id))
  }
  @objc private func chooseImage() { guard !busy else { return }; onAction(.chooseBackground) }
  @objc private func togglePause() {
    guard !busy else { return }
    let nextAction: Action?
    if snapshot.session == "active" {
      nextAction = .pause
    } else if !snapshot.themeID.isEmpty {
      nextAction = .apply(snapshot.themeID)
    } else {
      nextAction = nil
    }
    guard let action = nextAction else { return }
    let pausing = snapshot.session == "active"
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: pausing
        ? text("Save appearance changes before pausing skin?", "暂停皮肤前是否保存外观修改？")
        : text("Save appearance changes before resuming skin?", "恢复皮肤前是否保存外观修改？"),
      informative: text("Save or discard your unsaved edits for “\(name)” first.",
                        "继续前请先保存或放弃「\(name)」未保存的外观修改。"),
      saveButtonTitle: text("Save & Continue", "保存并继续"),
      discardButtonTitle: text("Discard & Continue", "放弃并继续"),
      then: { [weak self] in self?.onAction(action) }
    )
  }
  @objc private func recoverCurrentThemeAction() {
    guard !busy else { return }
    let name = appearanceView.activeThemeDisplayName
    guardUnsavedAppearanceDraft(
      title: text("Save appearance changes before saving current theme?", "保存当前主题前是否保存外观修改？"),
      informative: text("Save or discard your unsaved edits for “\(name)” first.",
                        "继续前请先保存或放弃「\(name)」未保存的外观修改。"),
      saveButtonTitle: text("Save & Continue", "保存并继续"),
      discardButtonTitle: text("Discard & Continue", "放弃并继续"),
      then: { [weak self] in self?.onAction(.recoverCurrentTheme) }
    )
  }

  @objc private func openFolder() { onAction(.openThemesFolder) }
  @objc private func openGallery() { onAction(.openGallery) }
  @objc private func openStudio() { onAction(.openStudio) }
  private func text(_ english: String, _ chinese: String) -> String { self.chinese ? chinese : english }
}
