import AppKit
import DreamSkinCore
import UniformTypeIdentifiers

@MainActor
struct ThemeAppearanceValues: Equatable {
  var shell: String?
  var overlayColor: String?
  var imageFocusX: Double?
  var imageFocusY: Double?
  var imageZoom: Double?
  var overlayOpacity: Double?
  var textColor: String?
  var mutedColor: String?
  var accentColor: String?
  var caretColor: String?
  var composerColor: String?
  var composerBlur: Double?
  var menuColor: String?
  var menuTransparency: Double?
  var menuBlur: Double?
  var borderOpacity: Double?
  var transparencyEnabled: Bool = true
  var followTheme: Bool = false
  var globalTransparency: Double?
  var sidebar: Double?
  var message: Double?
  var messageFocused: Double?
  var composer: Double?
  var composerFocused: Double?
  var presetKey: String?
}

@MainActor
enum ThemeAppearanceConnectionState: Equatable {
  case verifiedLive
  case connecting
  case disconnected
  case previewFailed(String)
}

enum ThemeAppearanceSaveError: LocalizedError, Equatable {
  case conflict(String)
  case failed(String)

  var errorDescription: String? {
    switch self {
    case .conflict(let message), .failed(let message): return message
    }
  }
}

@MainActor
struct ThemeAppearanceWorkspaceData: Equatable {
  var themeID: String
  var current: ThemeAppearanceValues
  var authoredTransparency: Double
  var selectedProfile: String?
  var profiles: [String: ThemeAppearanceValues]
  var presets: [String: ThemeAppearanceValues]
  var isLiveTarget: Bool
  var canEditInCodex: Bool
  var connectionState: ThemeAppearanceConnectionState? = nil
  var offlineReason: String? = nil
  var canOpenCodex = false
  var safeCSS: String = ""

  var resolvedConnectionState: ThemeAppearanceConnectionState {
    if let connectionState { return connectionState }
    return canEditInCodex ? .verifiedLive : .disconnected
  }
}

@MainActor
protocol ThemeAppearanceHost: AnyObject {
  func loadAppearance(for themeID: String) -> ThemeAppearanceWorkspaceData
  func beginAppearanceEditing(for themeID: String) throws
  func endAppearanceEditing() throws
  func previewAppearance(for themeID: String, values: ThemeAppearanceValues) throws
  func previewAppearanceAsync(for themeID: String, values: ThemeAppearanceValues, completion: @escaping (Result<Void, Error>) -> Void)
  func saveAppearance(for themeID: String, values: ThemeAppearanceValues,
                      selectedProfile: String?, profiles: [String: ThemeAppearanceValues]) throws
  func saveAppearance(for themeID: String, values: ThemeAppearanceValues,
                      selectedProfile: String?, profiles: [String: ThemeAppearanceValues], safeCSS: String?) throws
  func previewSafeCSSAsync(for themeID: String, css: String, completion: @escaping (Result<Void, Error>) -> Void)
  func setPickPartModeAsync(for themeID: String, active: Bool, completion: @escaping (Result<Void, Error>) -> Void)
  func highlightPartAsync(for themeID: String, part: SafeCSSPart?)
  func setPickedPartHandler(_ handler: ((String?) -> Void)?)
  func copyAppearance(from sourceThemeID: String, values: ThemeAppearanceValues, to targetThemeID: String) throws
}

extension ThemeAppearanceHost {
  func previewAppearanceAsync(for themeID: String, values: ThemeAppearanceValues, completion: @escaping (Result<Void, Error>) -> Void) {
    do { try previewAppearance(for: themeID, values: values); completion(.success(())) }
    catch { completion(.failure(error)) }
  }
  func saveAppearance(for themeID: String, values: ThemeAppearanceValues,
                      selectedProfile: String?, profiles: [String: ThemeAppearanceValues], safeCSS: String?) throws {
    try saveAppearance(for: themeID, values: values, selectedProfile: selectedProfile, profiles: profiles)
  }
  func previewSafeCSSAsync(for themeID: String, css: String, completion: @escaping (Result<Void, Error>) -> Void) {
    completion(.success(()))
  }
  func setPickPartModeAsync(for themeID: String, active: Bool, completion: @escaping (Result<Void, Error>) -> Void) {
    completion(.failure(CocoaError(.userCancelled)))
  }
  func highlightPartAsync(for themeID: String, part: SafeCSSPart?) {}
  func setPickedPartHandler(_ handler: ((String?) -> Void)?) {}
  func beginAppearanceEditing(for themeID: String) throws {}
  func endAppearanceEditing() throws {}
}

@MainActor
enum NativeStyle {
  static func isDark(_ appearance: NSAppearance) -> Bool {
    appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
  }

  static func dynamic(light: NSColor, dark: NSColor) -> NSColor {
    NSColor(name: nil) { appearance in isDark(appearance) ? dark : light }
  }

  static let wallpaperMatte = dynamic(
    light: NSColor(srgbRed: 0.93, green: 0.935, blue: 0.945, alpha: 1),
    dark: NSColor(srgbRed: 0.08, green: 0.084, blue: 0.092, alpha: 1)
  )
  static let barFill = dynamic(
    light: NSColor(srgbRed: 0.988, green: 0.990, blue: 0.994, alpha: 1),
    dark: NSColor(srgbRed: 0.125, green: 0.130, blue: 0.144, alpha: 1)
  )
  static let canvasSurface = dynamic(
    light: NSColor(srgbRed: 0.962, green: 0.966, blue: 0.974, alpha: 1),
    dark: NSColor(srgbRed: 0.105, green: 0.110, blue: 0.122, alpha: 1)
  )
  static let cardSurface = dynamic(
    light: NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 1),
    dark: NSColor(srgbRed: 0.155, green: 0.160, blue: 0.176, alpha: 1)
  )
  static let subtleSurface = dynamic(
    light: NSColor(srgbRed: 0.974, green: 0.977, blue: 0.984, alpha: 1),
    dark: NSColor(srgbRed: 0.132, green: 0.137, blue: 0.150, alpha: 1)
  )
  static let hairline = dynamic(
    light: NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.085),
    dark: NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.095)
  )
  static let innerHairline = dynamic(
    light: NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.06),
    dark: NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.065)
  )
  static let artworkStroke = dynamic(
    light: NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.10),
    dark: NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.12)
  )
  static let greenInk = dynamic(
    light: NSColor(srgbRed: 0.07, green: 0.49, blue: 0.23, alpha: 1),
    dark: NSColor(srgbRed: 0.34, green: 0.86, blue: 0.51, alpha: 1)
  )
  static let indigoInk = dynamic(
    light: NSColor(srgbRed: 0.25, green: 0.31, blue: 0.76, alpha: 1),
    dark: NSColor(srgbRed: 0.60, green: 0.67, blue: 1, alpha: 1)
  )
  static let orangeInk = dynamic(
    light: NSColor(srgbRed: 0.72, green: 0.38, blue: 0.02, alpha: 1),
    dark: NSColor(srgbRed: 1, green: 0.69, blue: 0.27, alpha: 1)
  )
  static let redInk = dynamic(
    light: NSColor(srgbRed: 0.76, green: 0.13, blue: 0.15, alpha: 1),
    dark: NSColor(srgbRed: 1, green: 0.45, blue: 0.43, alpha: 1)
  )
  static let secondaryCardTitle = dynamic(
    light: NSColor(srgbRed: 0.12, green: 0.13, blue: 0.16, alpha: 0.84),
    dark: NSColor(srgbRed: 0.94, green: 0.95, blue: 0.97, alpha: 0.82)
  )

  static func tintedImage(_ image: NSImage, color: NSColor, appearance: NSAppearance) -> NSImage {
    var resolved = color
    appearance.performAsCurrentDrawingAppearance {
      resolved = color.usingColorSpace(.sRGB) ?? color
    }
    let copy = NSImage(size: image.size)
    copy.lockFocus()
    image.draw(in: NSRect(origin: .zero, size: image.size), from: .zero, operation: .sourceOver, fraction: 1)
    resolved.set()
    NSRect(origin: .zero, size: image.size).fill(using: .sourceIn)
    copy.unlockFocus()
    return copy
  }
}

@MainActor
final class LibraryRootView: NSView {
  var onLayout: (() -> Void)?
  var onDragHover: ((Bool) -> Void)?
  var onDropFile: ((URL) -> Void)?
  var onEscapeKey: (() -> Void)?
  var acceptsDrops = true

  override var isFlipped: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    registerForDraggedTypes([.fileURL])
  }

  required init?(coder: NSCoder) { nil }

  override func layout() { super.layout(); onLayout?() }

  override func cancelOperation(_ sender: Any?) {
    onEscapeKey?()
  }

  private func supportedURL(from info: NSDraggingInfo) -> URL? {
    guard acceptsDrops else { return nil }
    let options: [NSPasteboard.ReadingOptionKey: Any] = [.urlReadingFileURLsOnly: true]
    guard let urls = info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: options) as? [URL],
          urls.count == 1, let url = urls.first, url.isFileURL else { return nil }
    let ext = url.pathExtension.lowercased()
    guard ["zip", "png", "jpg", "jpeg", "webp", "heic", "tiff", "tif"].contains(ext) else { return nil }
    return url
  }

  override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
    guard supportedURL(from: sender) != nil else { return [] }
    onDragHover?(true)
    return .copy
  }

  override func draggingExited(_ sender: NSDraggingInfo?) {
    onDragHover?(false)
  }

  override func draggingEnded(_ sender: NSDraggingInfo) {
    onDragHover?(false)
  }

  override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
    onDragHover?(false)
    guard let url = supportedURL(from: sender) else { return false }
    onDropFile?(url)
    return true
  }
}

@MainActor
final class ContentPaneView: NSView {
  var fill: NSColor = .windowBackgroundColor
  var topHairline = false
  var bottomHairline = false
  override var isFlipped: Bool { true }

  override func draw(_ dirtyRect: NSRect) {
    fill.setFill()
    bounds.fill()
    NativeStyle.hairline.setFill()
    if topHairline { NSRect(x: 0, y: 0, width: bounds.width, height: 1).fill() }
    if bottomHairline { NSRect(x: 0, y: bounds.height - 1, width: bounds.width, height: 1).fill() }
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class FlippedVisualEffectView: NSVisualEffectView {
  override var isFlipped: Bool { true }
}

@MainActor
final class HairlineView: NSView {
  override func draw(_ dirtyRect: NSRect) {
    NativeStyle.hairline.setFill()
    bounds.fill()
  }
  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class InlineBannerView: NSView {
  var isError = false { didSet { needsDisplay = true } }
  override var isFlipped: Bool { true }

  override func draw(_ dirtyRect: NSRect) {
    let dark = NativeStyle.isDark(effectiveAppearance)
    let fill = isError
      ? NSColor.systemRed.withAlphaComponent(dark ? 0.14 : 0.075)
      : (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.04) : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.03))
    fill.setFill()
    bounds.fill()
    NativeStyle.hairline.setFill()
    NSRect(x: 0, y: bounds.height - 1, width: bounds.width, height: 1).fill()
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class DropOverlayView: NSView {
  let titleLabel = NSTextField(labelWithString: "")
  let subtitleLabel = NSTextField(labelWithString: "")
  override var isFlipped: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    titleLabel.font = .systemFont(ofSize: 18, weight: .semibold)
    titleLabel.alignment = .center
    subtitleLabel.font = .systemFont(ofSize: 13)
    subtitleLabel.textColor = .secondaryLabelColor
    subtitleLabel.alignment = .center
    addSubview(titleLabel)
    addSubview(subtitleLabel)
  }

  required init?(coder: NSCoder) { nil }

  override func layout() {
    super.layout()
    let cy = floor(bounds.height / 2)
    titleLabel.frame = NSRect(x: 32, y: cy - 20, width: max(120, bounds.width - 64), height: 24)
    subtitleLabel.frame = NSRect(x: 32, y: cy + 8, width: max(120, bounds.width - 64), height: 20)
  }

  override func draw(_ dirtyRect: NSRect) {
    let dark = NativeStyle.isDark(effectiveAppearance)
    (dark ? NSColor(srgbRed: 0.08, green: 0.09, blue: 0.11, alpha: 0.88)
      : NSColor(srgbRed: 0.97, green: 0.98, blue: 0.99, alpha: 0.90)).setFill()
    bounds.fill()

    let inset = bounds.insetBy(dx: 24, dy: 24)
    let path = NSBezierPath(roundedRect: inset, xRadius: 12, yRadius: 12)
    path.setLineDash([6, 5], count: 2, phase: 0)
    path.lineWidth = 2
    NSColor.controlAccentColor.withAlphaComponent(0.75).setStroke()
    path.stroke()
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class QuickLookLightboxView: NSView {
  var onDismiss: (() -> Void)?
  var onStep: ((Int) -> Void)?
  var showsNavigation = false {
    didSet {
      prevButton.isHidden = !showsNavigation
      nextButton.isHidden = !showsNavigation
      needsLayout = true
    }
  }
  let imageView = LibraryWallpaperView()
  let titleLabel = NSTextField(labelWithString: "")
  let subtitleLabel = NSTextField(labelWithString: "")
  let prevButton = MacPushButton()
  let nextButton = MacPushButton()
  let closeButton = MacPushButton()
  override var isFlipped: Bool { true }
  override var acceptsFirstResponder: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    imageView.crops = false
    imageView.cornerRadius = 10
    titleLabel.font = .systemFont(ofSize: 15, weight: .semibold)
    titleLabel.textColor = .white
    titleLabel.lineBreakMode = .byTruncatingTail
    subtitleLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .regular)
    subtitleLabel.textColor = NSColor.white.withAlphaComponent(0.72)
    subtitleLabel.lineBreakMode = .byTruncatingTail

    prevButton.kind = .darkGlass
    prevButton.symbolName = "chevron.left"
    prevButton.target = self
    prevButton.action = #selector(stepPrev)
    prevButton.isHidden = true

    nextButton.kind = .darkGlass
    nextButton.symbolName = "chevron.right"
    nextButton.target = self
    nextButton.action = #selector(stepNext)
    nextButton.isHidden = true

    closeButton.kind = .darkGlass
    closeButton.target = self
    closeButton.action = #selector(dismissSelf)
    for view in [imageView, prevButton, nextButton, titleLabel, subtitleLabel, closeButton] { addSubview(view) }
  }

  required init?(coder: NSCoder) { nil }

  override func keyDown(with event: NSEvent) {
    switch event.keyCode {
    case 49, 53:
      onDismiss?()
    case 123:
      onStep?(-1)
    case 124:
      onStep?(1)
    default:
      super.keyDown(with: event)
    }
  }

  override func cancelOperation(_ sender: Any?) {
    onDismiss?()
  }

  override func mouseDown(with event: NSEvent) {
    let point = convert(event.locationInWindow, from: nil)
    if !imageView.frame.contains(point) { onDismiss?() }
  }

  override func layout() {
    super.layout()
    let pad: CGFloat = 52
    let footerH: CGFloat = 56
    let availW = max(240, bounds.width - pad * 2)
    let availH = max(160, bounds.height - pad - footerH - 20)
    let aspectW = min(availW, floor(availH * 16 / 9))
    let aspectH = min(availH, floor(aspectW * 9 / 16))
    imageView.frame = NSRect(x: floor((bounds.width - aspectW) / 2),
                             y: floor((bounds.height - footerH - aspectH) / 2),
                             width: aspectW, height: aspectH)
    let navY = imageView.frame.midY - 18
    prevButton.frame = NSRect(x: max(10, imageView.frame.minX - 42), y: navY, width: 32, height: 36)
    nextButton.frame = NSRect(x: min(bounds.width - 42, imageView.frame.maxX + 10), y: navY, width: 32, height: 36)

    let barY = imageView.frame.maxY + 14
    let closeW = max(76, closeButton.intrinsicContentSize.width)
    closeButton.frame = NSRect(x: imageView.frame.maxX - closeW, y: barY + 4, width: closeW, height: 28)
    let textW = max(120, closeButton.frame.minX - imageView.frame.minX - 16)
    titleLabel.frame = NSRect(x: imageView.frame.minX, y: barY, width: textW, height: 20)
    subtitleLabel.frame = NSRect(x: imageView.frame.minX, y: barY + 21, width: textW, height: 16)
  }

  override func draw(_ dirtyRect: NSRect) {
    NSColor(srgbRed: 0.035, green: 0.04, blue: 0.055, alpha: 0.965).setFill()
    bounds.fill()
    if !imageView.frame.isEmpty {
      NSGraphicsContext.saveGraphicsState()
      let shadow = NSShadow()
      shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.55)
      shadow.shadowOffset = NSSize(width: 0, height: -8)
      shadow.shadowBlurRadius = 28
      shadow.set()
      NSColor(srgbRed: 0.02, green: 0.02, blue: 0.03, alpha: 1).setFill()
      NSBezierPath(roundedRect: imageView.frame, xRadius: 10, yRadius: 10).fill()
      NSGraphicsContext.restoreGraphicsState()
    }
  }

  @objc private func stepPrev() { onStep?(-1) }
  @objc private func stepNext() { onStep?(1) }
  @objc private func dismissSelf() { onDismiss?() }
}

@MainActor
final class InteractiveCollectionView: NSCollectionView {
  var onSpaceKey: (() -> Void)?
  var onDeleteKey: (() -> Void)?
  var onEscapeKey: (() -> Void)?

  override func keyDown(with event: NSEvent) {
    if event.keyCode == 49 {
      onSpaceKey?()
      return
    }
    if event.keyCode == 53 {
      onEscapeKey?()
      return
    }
    if event.keyCode == 51 && event.modifierFlags.contains(.command) {
      onDeleteKey?()
      return
    }
    super.keyDown(with: event)
  }
}

@MainActor
final class CountPillView: NSView {
  var text: String = "" { didSet { needsDisplay = true } }
  override var isFlipped: Bool { true }

  var preferredWidth: CGFloat {
    let font = NSFont.monospacedDigitSystemFont(ofSize: 11.5, weight: .medium)
    let w = ceil((text as NSString).size(withAttributes: [.font: font]).width)
    return max(22, w + 14)
  }

  override func draw(_ dirtyRect: NSRect) {
    guard !text.isEmpty else { return }
    let dark = NativeStyle.isDark(effectiveAppearance)
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    let path = NSBezierPath(roundedRect: rect, xRadius: rect.height / 2, yRadius: rect.height / 2)
    (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.085)
      : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.055)).setFill()
    path.fill()
    let font = NSFont.monospacedDigitSystemFont(ofSize: 11.5, weight: .medium)
    let ink = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.68)
      : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.62)
    let paragraph = NSMutableParagraphStyle()
    paragraph.alignment = .center
    let attr = NSAttributedString(string: text, attributes: [
      .font: font, .foregroundColor: ink, .paragraphStyle: paragraph
    ])
    let h = ceil((text as NSString).size(withAttributes: [.font: font]).height)
    attr.draw(in: NSRect(x: 0, y: floor((bounds.height - h) / 2), width: bounds.width, height: h))
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class SidebarSessionCardView: NSView {
  override var isFlipped: Bool { true }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let dark = NativeStyle.isDark(effectiveAppearance)
    let path = NSBezierPath(roundedRect: rect, xRadius: 9, yRadius: 9)
    (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.052)
      : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.036)).setFill()
    path.fill()
    (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.09)
      : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.075)).setStroke()
    path.lineWidth = 0.75
    path.stroke()
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class SidebarRowButton: NSButton {
  var symbolName: String
  var trailingSymbol: String?
  var badgeText: String = "" { didSet { needsDisplay = true } }
  var shortcutText: String = "" { didSet { needsDisplay = true } }
  var active = false { didSet { needsDisplay = true } }
  private var hovered = false { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?

  init(symbolName: String, trailingSymbol: String? = nil) {
    self.symbolName = symbolName
    self.trailingSymbol = trailingSymbol
    super.init(frame: .zero)
    isBordered = false
    focusRingType = .exterior
    setButtonType(.momentaryChange)
  }

  required init?(coder: NSCoder) { nil }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) { hovered = true }
  override func mouseExited(with event: NSEvent) { hovered = false }

  override func drawFocusRingMask() {
    NSBezierPath(roundedRect: bounds, xRadius: 7, yRadius: 7).fill()
  }

  override func draw(_ dirtyRect: NSRect) {
    let dark = NativeStyle.isDark(effectiveAppearance)
    let enabled = isEnabled
    let pressed = cell?.isHighlighted == true
    let path = NSBezierPath(roundedRect: bounds, xRadius: 7, yRadius: 7)

    if active {
      (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.12)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.08)).setFill()
      path.fill()
    } else if enabled && (pressed || hovered) {
      let alpha: CGFloat = pressed ? (dark ? 0.12 : 0.09) : (dark ? 0.065 : 0.045)
      (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: alpha)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: alpha)).setFill()
      path.fill()
    }

    let textColor: NSColor
    let iconColor: NSColor
    if !enabled {
      textColor = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.30)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.30)
      iconColor = textColor
    } else if active {
      textColor = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.96)
        : NSColor(srgbRed: 0.07, green: 0.08, blue: 0.11, alpha: 0.96)
      iconColor = .controlAccentColor
    } else {
      textColor = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.84)
        : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.84)
      iconColor = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.56)
        : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.54)
    }

    let symbolConfig = NSImage.SymbolConfiguration(pointSize: 13.5, weight: active ? .medium : .regular)
    if let icon = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil)?
      .withSymbolConfiguration(symbolConfig) {
      let tinted = NativeStyle.tintedImage(icon, color: iconColor, appearance: effectiveAppearance)
      let x = floor(10 + (18 - icon.size.width) / 2)
      let y = floor((bounds.height - icon.size.height) / 2)
      tinted.draw(in: NSRect(x: x, y: y, width: icon.size.width, height: icon.size.height),
                  from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    }

    var trailingReserved: CGFloat = 10
    if !badgeText.isEmpty {
      let badgeFont = NSFont.monospacedDigitSystemFont(ofSize: 11, weight: .medium)
      let badgeInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.52)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.48)
      let attr = NSAttributedString(string: badgeText, attributes: [.font: badgeFont, .foregroundColor: badgeInk])
      let size = attr.size()
      attr.draw(in: NSRect(x: bounds.width - 10 - ceil(size.width), y: floor((bounds.height - ceil(size.height)) / 2),
                           width: ceil(size.width) + 2, height: ceil(size.height)))
      trailingReserved = ceil(size.width) + 18
    } else if !shortcutText.isEmpty {
      let scFont = NSFont.systemFont(ofSize: 11, weight: .regular)
      let scInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.34)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.32)
      let attr = NSAttributedString(string: shortcutText, attributes: [.font: scFont, .foregroundColor: scInk])
      let size = attr.size()
      attr.draw(in: NSRect(x: bounds.width - 10 - ceil(size.width), y: floor((bounds.height - ceil(size.height)) / 2),
                           width: ceil(size.width) + 2, height: ceil(size.height)))
      trailingReserved = ceil(size.width) + 18
    } else if let trailingSymbol {
      let smallConfig = NSImage.SymbolConfiguration(pointSize: 9.5, weight: .semibold)
      if let arrow = NSImage(systemSymbolName: trailingSymbol, accessibilityDescription: nil)?
        .withSymbolConfiguration(smallConfig) {
        let arrowInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? 0.34 : 0.18)
          : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: enabled ? 0.30 : 0.16)
        let tinted = NativeStyle.tintedImage(arrow, color: arrowInk, appearance: effectiveAppearance)
        tinted.draw(in: NSRect(x: bounds.width - 10 - arrow.size.width,
                               y: floor((bounds.height - arrow.size.height) / 2),
                               width: arrow.size.width, height: arrow.size.height),
                    from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        trailingReserved = arrow.size.width + 18
      }
    }

    let font = NSFont.systemFont(ofSize: 13, weight: active ? .medium : .regular)
    let paragraph = NSMutableParagraphStyle()
    paragraph.lineBreakMode = .byTruncatingTail
    let attr = NSAttributedString(string: title, attributes: [
      .font: font, .foregroundColor: textColor, .paragraphStyle: paragraph
    ])
    let textHeight = ceil((title as NSString).size(withAttributes: [.font: font]).height)
    attr.draw(in: NSRect(x: 34, y: floor((bounds.height - textHeight) / 2),
                         width: max(0, bounds.width - 34 - trailingReserved), height: textHeight))
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class SidebarSectionLabel: NSTextField {
  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    isBezeled = false
    drawsBackground = false
    isEditable = false
    isSelectable = false
    font = .systemFont(ofSize: 11, weight: .semibold)
    textColor = .tertiaryLabelColor
  }
  required init?(coder: NSCoder) { nil }
}

@MainActor
final class SidebarContextualRowButton: NSButton {
  var subtitle: String = "" { didSet { needsDisplay = true } }
  var hasUnsavedDot = false { didSet { needsDisplay = true } }
  var active = false { didSet { needsDisplay = true } }
  var hoverMessage: String?
  var onHoverChanged: ((NSView, String?) -> Void)?
  private var hovered = false { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    isBordered = false
    focusRingType = .exterior
    setButtonType(.momentaryChange)
  }

  required init?(coder: NSCoder) { nil }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) {
    hovered = true
    if let msg = hoverMessage ?? toolTip, !msg.isEmpty { onHoverChanged?(self, msg) }
  }
  override func mouseExited(with event: NSEvent) {
    hovered = false
    onHoverChanged?(self, nil)
  }
  override func mouseDown(with event: NSEvent) {
    onHoverChanged?(self, nil)
    super.mouseDown(with: event)
  }

  override func drawFocusRingMask() {
    NSBezierPath(roundedRect: NSRect(x: 12, y: 0, width: max(0, bounds.width - 12), height: bounds.height),
                 xRadius: 7, yRadius: 7).fill()
  }

  override func draw(_ dirtyRect: NSRect) {
    let dark = NativeStyle.isDark(effectiveAppearance)
    let enabled = isEnabled
    let pressed = cell?.isHighlighted == true

    // Subtle tree connector showing this editor belongs under My Themes
    let lineInk = active ? NSColor.controlAccentColor.withAlphaComponent(0.55)
      : (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.14) : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.12))
    lineInk.setFill()
    NSRect(x: 5, y: 4, width: 1.5, height: max(0, bounds.height - 8)).fill()

    let pillRect = NSRect(x: 12, y: 0, width: max(0, bounds.width - 12), height: bounds.height)
    let path = NSBezierPath(roundedRect: pillRect, xRadius: 7, yRadius: 7)
    if active {
      (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.12)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.08)).setFill()
      path.fill()
    } else if enabled && (pressed || hovered) {
      let alpha: CGFloat = pressed ? (dark ? 0.12 : 0.09) : (dark ? 0.065 : 0.045)
      (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: alpha)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: alpha)).setFill()
      path.fill()
    }

    let titleInk: NSColor
    let subInk: NSColor
    let iconInk: NSColor
    if !enabled {
      titleInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.30) : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.30)
      subInk = titleInk
      iconInk = titleInk
    } else if active {
      titleInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.96) : NSColor(srgbRed: 0.07, green: 0.08, blue: 0.11, alpha: 0.96)
      subInk = .controlAccentColor
      iconInk = .controlAccentColor
    } else {
      titleInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.84) : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.84)
      subInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.50) : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.50)
      iconInk = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.56) : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.54)
    }

    let symConfig = NSImage.SymbolConfiguration(pointSize: 12, weight: active ? .medium : .regular)
    if let icon = NSImage(systemSymbolName: "slider.horizontal.3", accessibilityDescription: nil)?
      .withSymbolConfiguration(symConfig) {
      let tinted = NativeStyle.tintedImage(icon, color: iconInk, appearance: effectiveAppearance)
      tinted.draw(in: NSRect(x: 20, y: 7, width: icon.size.width, height: icon.size.height),
                  from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    }

    let dotReserve: CGFloat = hasUnsavedDot ? 16 : 8
    if hasUnsavedDot {
      NSColor.systemOrange.setFill()
      NSBezierPath(ovalIn: NSRect(x: bounds.width - 13, y: 10, width: 6, height: 6)).fill()
    }

    let titleFont = NSFont.systemFont(ofSize: 12.5, weight: active ? .semibold : .medium)
    let para = NSMutableParagraphStyle()
    para.lineBreakMode = .byTruncatingTail
    let titleAttr = NSAttributedString(string: title, attributes: [
      .font: titleFont, .foregroundColor: titleInk, .paragraphStyle: para
    ])
    titleAttr.draw(in: NSRect(x: 39, y: 5, width: max(0, bounds.width - 39 - dotReserve), height: 15))

    let subFont = NSFont.systemFont(ofSize: 11, weight: .regular)
    let subAttr = NSAttributedString(string: subtitle, attributes: [
      .font: subFont, .foregroundColor: subInk, .paragraphStyle: para
    ])
    subAttr.draw(in: NSRect(x: 39, y: 21, width: max(0, bounds.width - 39 - 8), height: 14))
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class MacPushButton: NSButton {
  enum Kind { case primary, secondary, compactSecondary, toolbar, subtle, cardPill, darkGlass }

  var kind: Kind = .secondary { didSet { needsDisplay = true; invalidateIntrinsicContentSize() } }
  var symbolName: String? { didSet { needsDisplay = true; invalidateIntrinsicContentSize() } }
  var destructive = false { didSet { needsDisplay = true } }
  var hoverMessage: String?
  var onHoverChanged: ((NSView, String?) -> Void)?
  private var hovered = false { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    title = ""
    isBordered = false
    focusRingType = .exterior
    setButtonType(.momentaryChange)
  }

  required init?(coder: NSCoder) { nil }

  override var intrinsicContentSize: NSSize {
    let fontSize: CGFloat
    switch kind {
    case .subtle, .cardPill: fontSize = 11.5
    case .compactSecondary: fontSize = 11.5
    case .toolbar, .darkGlass: fontSize = 12.5
    case .primary, .secondary: fontSize = 13
    }
    let weight: NSFont.Weight = (kind == .primary || kind == .cardPill || kind == .compactSecondary) ? .medium : .regular
    let labelFont = NSFont.systemFont(ofSize: fontSize, weight: weight)
    let titleWidth = title.isEmpty ? 0 : ceil((title as NSString).size(withAttributes: [.font: labelFont]).width)
    let symbolSize: CGFloat = kind == .cardPill ? 11 : (kind == .compactSecondary ? 11 : (kind == .toolbar ? 12 : 12.5))
    let symbolConfig = NSImage.SymbolConfiguration(pointSize: symbolSize, weight: kind == .primary ? .medium : .regular)
    let iconWidth = symbolName.flatMap {
      NSImage(systemSymbolName: $0, accessibilityDescription: nil)?.withSymbolConfiguration(symbolConfig)?.size.width
    }.map { ceil($0) } ?? 0
    let gap: CGFloat = (iconWidth > 0 && titleWidth > 0) ? (kind == .cardPill || kind == .compactSecondary ? 4.5 : 6) : 0
    let pad: CGFloat = title.isEmpty ? 12
      : (kind == .subtle ? 8
         : (kind == .cardPill ? 14
            : (kind == .compactSecondary ? 16
               : (kind == .toolbar ? 16 : 26))))
    let height: CGFloat = kind == .subtle ? 18
      : (kind == .cardPill ? 24
         : (kind == .compactSecondary || kind == .toolbar ? 26 : 30))
    return NSSize(width: titleWidth + iconWidth + gap + pad, height: height)
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) {
    hovered = true
    if let msg = hoverMessage ?? toolTip, !msg.isEmpty { onHoverChanged?(self, msg) }
  }
  override func mouseExited(with event: NSEvent) {
    hovered = false
    onHoverChanged?(self, nil)
  }
  override func mouseDown(with event: NSEvent) {
    onHoverChanged?(self, nil)
    super.mouseDown(with: event)
  }

  override func drawFocusRingMask() {
    NSBezierPath(roundedRect: bounds, xRadius: 7, yRadius: 7).fill()
  }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let radius: CGFloat = (kind == .primary || kind == .secondary || kind == .darkGlass) ? 7 : 6
    let path = NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius)
    let dark = NativeStyle.isDark(effectiveAppearance)
    let enabled = isEnabled
    let pressed = cell?.isHighlighted == true

    let foreground: NSColor
    switch kind {
    case .primary:
      let base = NSColor.controlAccentColor
      let top = !enabled ? base.withAlphaComponent(dark ? 0.30 : 0.38)
        : pressed ? (base.blended(withFraction: 0.14, of: .black) ?? base)
        : (base.blended(withFraction: hovered ? 0.10 : 0.05, of: .white) ?? base)
      let bottom = !enabled ? base.withAlphaComponent(dark ? 0.30 : 0.38)
        : (base.blended(withFraction: pressed ? 0.22 : 0.08, of: .black) ?? base)
      if enabled && !dark {
        NSGraphicsContext.saveGraphicsState()
        let shadow = NSShadow()
        shadow.shadowColor = base.withAlphaComponent(0.26)
        shadow.shadowOffset = NSSize(width: 0, height: -1)
        shadow.shadowBlurRadius = 3
        shadow.set()
        top.setFill(); path.fill()
        NSGraphicsContext.restoreGraphicsState()
      }
      if let gradient = NSGradient(starting: top, ending: bottom) {
        gradient.draw(in: path, angle: 90)
      } else {
        top.setFill(); path.fill()
      }
      if enabled {
        // Subtle top inner specular highlight
        NSGraphicsContext.saveGraphicsState()
        path.addClip()
        NSColor.white.withAlphaComponent(pressed ? 0.08 : 0.24).setStroke()
        let inner = NSBezierPath(roundedRect: rect.insetBy(dx: 0.5, dy: 0.75), xRadius: max(0, radius - 0.5), yRadius: max(0, radius - 0.5))
        inner.lineWidth = 0.75
        inner.stroke()
        NSGraphicsContext.restoreGraphicsState()
        NSColor.black.withAlphaComponent(dark ? 0.28 : 0.12).setStroke()
        path.lineWidth = 0.75
        path.stroke()
      }
      foreground = NSColor.white.withAlphaComponent(enabled ? 0.98 : 0.65)

    case .secondary, .compactSecondary:
      if dark {
        let topAlpha: CGFloat = !enabled ? 0.045 : pressed ? 0.19 : hovered ? 0.165 : 0.115
        let botAlpha: CGFloat = !enabled ? 0.035 : pressed ? 0.15 : hovered ? 0.125 : 0.075
        let top = (enabled && hovered && destructive) ? NSColor.systemRed.withAlphaComponent(0.26)
          : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: topAlpha)
        let bot = (enabled && hovered && destructive) ? NSColor.systemRed.withAlphaComponent(0.18)
          : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: botAlpha)
        if let gradient = NSGradient(starting: top, ending: bot) {
          gradient.draw(in: path, angle: 90)
        } else {
          top.setFill(); path.fill()
        }
        if enabled {
          NSGraphicsContext.saveGraphicsState()
          path.addClip()
          NSColor(srgbRed: 1, green: 1, blue: 1, alpha: pressed ? 0.06 : 0.13).setFill()
          NSRect(x: rect.minX, y: rect.minY, width: rect.width, height: 1).fill()
          NSGraphicsContext.restoreGraphicsState()
        }
        let border = (enabled && hovered && destructive)
          ? NSColor.systemRed.withAlphaComponent(0.45)
          : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? 0.125 : 0.055)
        border.setStroke()
        path.lineWidth = 0.75; path.stroke()
        foreground = (enabled && hovered && destructive)
          ? NativeStyle.redInk
          : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? 0.92 : 0.34)
      } else {
        let top = !enabled ? NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.025)
          : pressed ? NSColor(srgbRed: 0.93, green: 0.936, blue: 0.946, alpha: 1)
          : hovered ? (destructive ? NSColor.systemRed.withAlphaComponent(0.08) : NSColor(srgbRed: 0.992, green: 0.994, blue: 0.998, alpha: 1))
          : NSColor.white
        let bot = !enabled ? NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.025)
          : pressed ? NSColor(srgbRed: 0.91, green: 0.916, blue: 0.928, alpha: 1)
          : hovered ? (destructive ? NSColor.systemRed.withAlphaComponent(0.06) : NSColor(srgbRed: 0.962, green: 0.966, blue: 0.974, alpha: 1))
          : NSColor(srgbRed: 0.976, green: 0.979, blue: 0.985, alpha: 1)
        if enabled {
          NSGraphicsContext.saveGraphicsState()
          let shadow = NSShadow()
          shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: hovered ? 0.095 : 0.07)
          shadow.shadowOffset = NSSize(width: 0, height: -0.75)
          shadow.shadowBlurRadius = 1.75
          shadow.set()
          top.setFill(); path.fill()
          NSGraphicsContext.restoreGraphicsState()
        }
        if let gradient = NSGradient(starting: top, ending: bot) {
          gradient.draw(in: path, angle: 90)
        } else {
          top.setFill(); path.fill()
        }
        let border = (enabled && hovered && destructive)
          ? NSColor.systemRed.withAlphaComponent(0.32)
          : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: enabled ? (hovered ? 0.18 : 0.14) : 0.07)
        border.setStroke()
        path.lineWidth = 0.75; path.stroke()
        foreground = (enabled && hovered && destructive)
          ? NativeStyle.redInk
          : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: enabled ? 0.90 : 0.34)
      }

    case .toolbar, .subtle:
      if enabled && (pressed || hovered) {
        let alpha: CGFloat = pressed ? (dark ? 0.14 : 0.10) : (dark ? 0.08 : 0.055)
        (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: alpha)
          : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: alpha)).setFill()
        path.fill()
      }
      foreground = kind == .subtle && enabled
        ? .controlAccentColor
        : (dark
          ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? 0.86 : 0.32)
          : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: enabled ? 0.84 : 0.32))

    case .cardPill:
      let pillPath = NSBezierPath(roundedRect: rect, xRadius: 5.5, yRadius: 5.5)
      let fill = pressed
        ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.24)
        : hovered ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.16)
        : NSColor.clear
      if fill != .clear { fill.setFill(); pillPath.fill() }
      foreground = NSColor.white.withAlphaComponent(enabled ? 0.96 : 0.45)

    case .darkGlass:
      let fillAlpha: CGFloat = pressed ? 0.28 : hovered ? 0.22 : 0.14
      NSColor(srgbRed: 1, green: 1, blue: 1, alpha: fillAlpha).setFill()
      path.fill()
      NSColor(srgbRed: 1, green: 1, blue: 1, alpha: hovered ? 0.30 : 0.20).setStroke()
      path.lineWidth = 0.75
      path.stroke()
      foreground = NSColor.white.withAlphaComponent(enabled ? 0.95 : 0.42)
    }

    let fontSize: CGFloat
    switch kind {
    case .subtle, .cardPill, .compactSecondary: fontSize = 11.5
    case .toolbar, .darkGlass: fontSize = 12.5
    case .primary, .secondary: fontSize = 13
    }
    let weight: NSFont.Weight = (kind == .primary || kind == .cardPill || kind == .compactSecondary || kind == .darkGlass) ? .medium : .regular
    let labelFont = NSFont.systemFont(ofSize: fontSize, weight: weight)
    let paragraph = NSMutableParagraphStyle()
    paragraph.lineBreakMode = .byTruncatingTail
    let attr = NSAttributedString(string: title, attributes: [
      .font: labelFont, .foregroundColor: foreground, .paragraphStyle: paragraph
    ])
    let symbolSize: CGFloat = kind == .cardPill ? 11 : (kind == .compactSecondary ? 11 : (kind == .toolbar ? 12 : 12.5))
    let symbolConfig = NSImage.SymbolConfiguration(pointSize: symbolSize, weight: kind == .primary ? .medium : .regular)
    let icon = symbolName.flatMap {
      NSImage(systemSymbolName: $0, accessibilityDescription: nil)?.withSymbolConfiguration(symbolConfig)
    }
    let iconSize = icon?.size ?? .zero
    let gap: CGFloat = (icon != nil && !title.isEmpty) ? (kind == .cardPill || kind == .compactSecondary ? 4.5 : 6) : 0
    let maxTextWidth = max(0, bounds.width - 12 - iconSize.width - gap)
    let textWidth = min(maxTextWidth, ceil((title as NSString).size(withAttributes: [.font: labelFont]).width))
    let textHeight = ceil((title as NSString).size(withAttributes: [.font: labelFont]).height)
    let totalWidth = iconSize.width + gap + textWidth
    var cursorX = floor((bounds.width - totalWidth) / 2)

    if let icon {
      let tinted = NativeStyle.tintedImage(icon, color: foreground, appearance: effectiveAppearance)
      tinted.draw(in: NSRect(x: cursorX, y: floor((bounds.height - iconSize.height) / 2),
                             width: iconSize.width, height: iconSize.height),
                  from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
      cursorX += iconSize.width + gap
    }
    if !title.isEmpty {
      attr.draw(in: NSRect(x: cursorX, y: floor((bounds.height - textHeight) / 2),
                           width: textWidth + 2, height: textHeight))
    }
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class MacMenuPopUpButton: NSPopUpButton {
  var symbolName = "ellipsis" { didSet { needsDisplay = true } }
  var drawsChrome = false { didSet { needsDisplay = true } }
  var prefersUpward = false
  private var hovered = false { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?

  override init(frame buttonFrame: NSRect, pullsDown flag: Bool) {
    super.init(frame: buttonFrame, pullsDown: flag)
    isBordered = false
    focusRingType = .exterior
    (cell as? NSPopUpButtonCell)?.arrowPosition = .noArrow
  }

  required init?(coder: NSCoder) { nil }

  override func mouseDown(with event: NSEvent) {
    guard isEnabled, let menu = self.menu else { return }
    let hiddenHeader = pullsDown && !menu.items.isEmpty
    let firstItem = hiddenHeader ? menu.items[0] : nil
    firstItem?.isHidden = true
    defer { firstItem?.isHidden = false }

    let visibleItems = menu.items.filter { !$0.isHidden }
    guard !visibleItems.isEmpty else { return }

    let menuFont = NSFont.menuFont(ofSize: 0)
    let maxItemW = visibleItems.reduce(CGFloat(156)) { best, item in
      guard !item.isSeparatorItem else { return best }
      let w = ceil((item.title as NSString).size(withAttributes: [.font: menuFont]).width) + 46
      return max(best, w)
    }
    let menuWidth = max(maxItemW, menu.size.width)
    let estimatedH = visibleItems.reduce(CGFloat(14)) { acc, item in
      acc + (item.isSeparatorItem ? 11 : 25)
    }
    let menuHeight = menu.size.height > 10 ? menu.size.height : estimatedH

    let frameInWindow = convert(bounds, to: nil)
    let windowWidth = window?.contentView?.bounds.width ?? 1040
    var anchorX: CGFloat = 0
    if frameInWindow.minX + menuWidth > windowWidth - 14 {
      anchorX = (windowWidth - 14 - menuWidth) - frameInWindow.minX
    }
    if frameInWindow.minX + anchorX < 14 {
      anchorX = 14 - frameInWindow.minX
    }

    let openUpward = prefersUpward || frameInWindow.minY < menuHeight + 18
    let anchorY: CGFloat = openUpward
      ? (isFlipped ? -menuHeight - 6 : bounds.height + menuHeight + 6)
      : (isFlipped ? bounds.height + 4 : -4)

    menu.popUp(positioning: nil, at: NSPoint(x: anchorX, y: anchorY), in: self)
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) { hovered = true }
  override func mouseExited(with event: NSEvent) { hovered = false }

  override func drawFocusRingMask() {
    NSBezierPath(roundedRect: bounds, xRadius: 6, yRadius: 6).fill()
  }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let path = NSBezierPath(roundedRect: rect, xRadius: 6, yRadius: 6)
    let dark = NativeStyle.isDark(effectiveAppearance)
    let enabled = isEnabled
    let pressed = cell?.isHighlighted == true

    if drawsChrome {
      if dark {
        let fill = !enabled ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.04)
          : pressed ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.19)
          : hovered ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.14)
          : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.10)
        fill.setFill(); path.fill()
        NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? 0.11 : 0.05).setStroke()
        path.lineWidth = 0.75; path.stroke()
      } else {
        let fill = !enabled ? NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.03)
          : pressed ? NSColor(srgbRed: 0.93, green: 0.935, blue: 0.945, alpha: 1)
          : hovered ? NSColor(srgbRed: 0.975, green: 0.978, blue: 0.984, alpha: 1)
          : NSColor.white
        fill.setFill(); path.fill()
        NSColor(srgbRed: 0, green: 0, blue: 0, alpha: enabled ? 0.15 : 0.07).setStroke()
        path.lineWidth = 0.75; path.stroke()
      }
    } else if enabled && (pressed || hovered) {
      let alpha: CGFloat = pressed ? (dark ? 0.14 : 0.10) : (dark ? 0.08 : 0.055)
      (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: alpha)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: alpha)).setFill()
      path.fill()
    }

    let config = NSImage.SymbolConfiguration(pointSize: symbolName == "chevron.down" ? 10 : 12.5, weight: .medium)
    guard let icon = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil)?
      .withSymbolConfiguration(config) else { return }
    let ink = dark
      ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? 0.80 : 0.30)
      : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: enabled ? 0.76 : 0.30)
    let tinted = NativeStyle.tintedImage(icon, color: ink, appearance: effectiveAppearance)
    tinted.draw(in: NSRect(x: floor((bounds.width - icon.size.width) / 2),
                           y: floor((bounds.height - icon.size.height) / 2),
                           width: icon.size.width, height: icon.size.height),
                from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class FloatingTipView: NSView {
  private let label = NSTextField(labelWithString: "")
  override var isFlipped: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    label.font = .systemFont(ofSize: 11.5, weight: .medium)
    label.alignment = .center
    label.lineBreakMode = .byTruncatingTail
    addSubview(label)
    isHidden = true
  }

  required init?(coder: NSCoder) { nil }

  override func hitTest(_ point: NSPoint) -> NSView? { nil }

  func present(text: String, anchor: NSView, in container: NSView) {
    guard !text.isEmpty, anchor.window === container.window, !anchor.isHidden else {
      isHidden = true
      return
    }
    label.stringValue = text
    let font = label.font ?? NSFont.systemFont(ofSize: 11.5, weight: .medium)
    let textW = ceil((text as NSString).size(withAttributes: [.font: font]).width)
    let tipW = min(max(64, textW + 20), max(140, container.bounds.width - 24))
    let tipH: CGFloat = 26

    let anchorRect = anchor.convert(anchor.bounds, to: container)
    var x = floor(anchorRect.midX - tipW / 2)
    x = max(12, min(container.bounds.width - 12 - tipW, x))
    var y = anchorRect.minY - tipH - 7
    if y < 10 { y = anchorRect.maxY + 7 }

    frame = NSRect(x: x, y: y, width: tipW, height: tipH)
    label.frame = NSRect(x: 9, y: 5, width: tipW - 18, height: 16)
    let dark = NativeStyle.isDark(effectiveAppearance)
    label.textColor = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.94) : NSColor.white
    isHidden = false
    needsDisplay = true
  }

  func dismiss() {
    isHidden = true
  }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let path = NSBezierPath(roundedRect: rect, xRadius: 6, yRadius: 6)
    let dark = NativeStyle.isDark(effectiveAppearance)
    NSGraphicsContext.saveGraphicsState()
    let shadow = NSShadow()
    shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: dark ? 0.42 : 0.24)
    shadow.shadowOffset = NSSize(width: 0, height: -2)
    shadow.shadowBlurRadius = 7
    shadow.set()
    (dark ? NSColor(srgbRed: 0.16, green: 0.17, blue: 0.20, alpha: 0.96)
      : NSColor(srgbRed: 0.12, green: 0.13, blue: 0.16, alpha: 0.94)).setFill()
    path.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSColor(srgbRed: 1, green: 1, blue: 1, alpha: dark ? 0.16 : 0.10).setStroke()
    path.lineWidth = 0.75
    path.stroke()
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class ToolStripButton: NSButton {
  var symbolName: String { didSet { needsDisplay = true; invalidateIntrinsicContentSize(); superview?.needsLayout = true } }
  var caption: String = "" { didSet { needsDisplay = true; invalidateIntrinsicContentSize(); superview?.needsLayout = true } }
  var compactCaption: String = "" { didSet { needsDisplay = true; invalidateIntrinsicContentSize(); superview?.needsLayout = true } }
  var usesCompactCaption: Bool = false { didSet { needsDisplay = true; invalidateIntrinsicContentSize() } }
  var destructive = false { didSet { needsDisplay = true } }
  var hoverMessage: String?
  var onHoverChanged: ((NSView, String?) -> Void)?
  private var hovered = false { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?

  init(symbolName: String) {
    self.symbolName = symbolName
    super.init(frame: .zero)
    title = ""
    isBordered = false
    focusRingType = .exterior
    setButtonType(.momentaryChange)
  }

  required init?(coder: NSCoder) { nil }

  var activeLabel: String {
    (usesCompactCaption && !compactCaption.isEmpty) ? compactCaption : caption
  }

  override var intrinsicContentSize: NSSize {
    let font = NSFont.systemFont(ofSize: 11.5, weight: .medium)
    let textW = activeLabel.isEmpty ? 0 : ceil((activeLabel as NSString).size(withAttributes: [.font: font]).width)
    let config = NSImage.SymbolConfiguration(pointSize: 11.5, weight: .regular)
    let iconW = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil)?
      .withSymbolConfiguration(config).map { ceil($0.size.width) } ?? 13
    let gap: CGFloat = textW > 0 ? 4.5 : 0
    return NSSize(width: iconW + gap + textW + 16, height: 24)
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) {
    hovered = true
    if let msg = hoverMessage ?? toolTip, !msg.isEmpty { onHoverChanged?(self, msg) }
  }
  override func mouseExited(with event: NSEvent) {
    hovered = false
    onHoverChanged?(self, nil)
  }
  override func mouseDown(with event: NSEvent) {
    onHoverChanged?(self, nil)
    super.mouseDown(with: event)
  }

  override func drawFocusRingMask() {
    NSBezierPath(roundedRect: bounds, xRadius: 5.5, yRadius: 5.5).fill()
  }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let path = NSBezierPath(roundedRect: rect, xRadius: 5.5, yRadius: 5.5)
    let dark = NativeStyle.isDark(effectiveAppearance)
    let enabled = isEnabled
    let pressed = cell?.isHighlighted == true

    // Quiet borderless macOS utility buttons: zero box clutter at rest, crisp tint on hover/press
    if enabled && (hovered || pressed) {
      let fill: NSColor
      if destructive {
        fill = NSColor.systemRed.withAlphaComponent(pressed ? (dark ? 0.26 : 0.16) : (dark ? 0.16 : 0.09))
      } else {
        let alpha: CGFloat = pressed ? (dark ? 0.15 : 0.095) : (dark ? 0.09 : 0.055)
        fill = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: alpha)
          : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: alpha)
      }
      fill.setFill()
      path.fill()
    }

    let config = NSImage.SymbolConfiguration(pointSize: 11.5, weight: .regular)
    let icon = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil)?
      .withSymbolConfiguration(config)
    let ink: NSColor
    if enabled && destructive {
      ink = (hovered || pressed) ? NativeStyle.redInk : NativeStyle.redInk.withAlphaComponent(dark ? 0.88 : 0.84)
    } else {
      ink = dark
        ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: enabled ? (hovered ? 0.94 : 0.74) : 0.28)
        : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: enabled ? (hovered ? 0.92 : 0.72) : 0.28)
    }

    let label = activeLabel
    let font = NSFont.systemFont(ofSize: 11.5, weight: .medium)
    let iconSize = icon?.size ?? .zero
    let gap: CGFloat = (icon != nil && !label.isEmpty) ? 4.5 : 0
    let textW = label.isEmpty ? 0 : min(max(0, bounds.width - 12 - iconSize.width - gap),
                                        ceil((label as NSString).size(withAttributes: [.font: font]).width))
    let textH = ceil((label as NSString).size(withAttributes: [.font: font]).height)
    let totalW = iconSize.width + gap + textW
    var x = floor((bounds.width - totalW) / 2)

    if let icon {
      let tinted = NativeStyle.tintedImage(icon, color: ink, appearance: effectiveAppearance)
      tinted.draw(in: NSRect(x: x, y: floor((bounds.height - iconSize.height) / 2),
                             width: iconSize.width, height: iconSize.height),
                  from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
      x += iconSize.width + gap
    }
    if !label.isEmpty {
      let paragraph = NSMutableParagraphStyle()
      paragraph.lineBreakMode = .byTruncatingTail
      let attr = NSAttributedString(string: label, attributes: [
        .font: font, .foregroundColor: ink, .paragraphStyle: paragraph
      ])
      attr.draw(in: NSRect(x: x, y: floor((bounds.height - textH) / 2), width: textW + 2, height: textH))
    }
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class ActionToolStripView: NSView {
  let leadingButtons: [ToolStripButton]
  let trailingButton: ToolStripButton
  var buttons: [ToolStripButton] { leadingButtons + [trailingButton] }
  override var isFlipped: Bool { true }

  init(leadingButtons: [ToolStripButton], trailingButton: ToolStripButton) {
    self.leadingButtons = leadingButtons
    self.trailingButton = trailingButton
    super.init(frame: .zero)
    for button in leadingButtons + [trailingButton] { addSubview(button) }
  }

  required init?(coder: NSCoder) { nil }

  override func layout() {
    super.layout()
    let compactLabels = bounds.width < 600
    for btn in buttons { btn.usesCompactCaption = compactLabels }
    let btnH: CGFloat = 24
    let y = floor((bounds.height - btnH) / 2)
    let gap: CGFloat = compactLabels ? 2 : 4

    let trailingW = ceil(trailingButton.intrinsicContentSize.width)
    trailingButton.frame = NSRect(x: max(0, bounds.width - trailingW), y: y, width: trailingW, height: btnH)

    var x: CGFloat = 0
    let limit = max(0, trailingButton.frame.minX - 8)
    for button in leadingButtons {
      let w = min(max(36, ceil(button.intrinsicContentSize.width)), max(36, limit - x))
      button.frame = NSRect(x: x, y: y, width: w, height: btnH)
      x = button.frame.maxX + gap
    }
  }
}

@MainActor
final class StatusDotView: NSView {
  var color: NSColor = .tertiaryLabelColor { didSet { needsDisplay = true } }
  override func draw(_ dirtyRect: NSRect) {
    color.setFill()
    NSBezierPath(ovalIn: bounds).fill()
  }
}

@MainActor
final class LibraryWallpaperView: NSImageView {
  var crops = false
  var showsPlaceholderIcon = true
  var cornerRadius: CGFloat = 8
  var onClick: (() -> Void)? { didSet { needsDisplay = true } }
  private var hovered = false { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    guard onClick != nil else { trackingAreaRef = nil; return }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) { hovered = true }
  override func mouseExited(with event: NSEvent) { hovered = false }
  override func mouseDown(with event: NSEvent) {
    if let onClick, image != nil {
      onClick()
    } else {
      super.mouseDown(with: event)
    }
  }

  override func draw(_ dirtyRect: NSRect) {
    let clip = NSBezierPath(roundedRect: bounds, xRadius: cornerRadius, yRadius: cornerRadius)
    NSGraphicsContext.saveGraphicsState()
    clip.addClip()
    NativeStyle.wallpaperMatte.setFill()
    bounds.fill()
    if let image, image.size.width > 0, image.size.height > 0 {
      NSGraphicsContext.current?.imageInterpolation = .high
      let ratio = crops
        ? max(bounds.width / image.size.width, bounds.height / image.size.height)
        : min(bounds.width / image.size.width, bounds.height / image.size.height)
      let size = NSSize(width: image.size.width * ratio, height: image.size.height * ratio)
      image.draw(in: NSRect(x: (bounds.width - size.width) / 2, y: (bounds.height - size.height) / 2,
                            width: size.width, height: size.height),
                 from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
      if hovered && onClick != nil {
        NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.36).setFill()
        bounds.fill()
        let config = NSImage.SymbolConfiguration(pointSize: 12, weight: .semibold)
        if let zoom = NSImage(systemSymbolName: "arrow.up.left.and.arrow.down.right", accessibilityDescription: nil)?
          .withSymbolConfiguration(config) {
          let tinted = NativeStyle.tintedImage(zoom, color: .white, appearance: effectiveAppearance)
          tinted.draw(in: NSRect(x: floor((bounds.width - zoom.size.width) / 2),
                                 y: floor((bounds.height - zoom.size.height) / 2),
                                 width: zoom.size.width, height: zoom.size.height),
                      from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        }
      }
    } else if showsPlaceholderIcon {
      let config = NSImage.SymbolConfiguration(pointSize: bounds.width < 80 ? 13 : 22, weight: .regular)
      if let symbol = NSImage(systemSymbolName: "photo", accessibilityDescription: nil)?
        .withSymbolConfiguration(config) {
        let dark = NativeStyle.isDark(effectiveAppearance)
        let tint = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.28)
          : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.24)
        let tinted = NativeStyle.tintedImage(symbol, color: tint, appearance: effectiveAppearance)
        tinted.draw(in: NSRect(x: floor((bounds.width - symbol.size.width) / 2),
                               y: floor((bounds.height - symbol.size.height) / 2),
                               width: symbol.size.width, height: symbol.size.height),
                    from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
      }
    }
    NSGraphicsContext.restoreGraphicsState()
    let strokeRect = bounds.insetBy(dx: 0.5, dy: 0.5)
    let strokePath = NSBezierPath(roundedRect: strokeRect, xRadius: max(0, cornerRadius - 0.5),
                                  yRadius: max(0, cornerRadius - 0.5))
    NativeStyle.artworkStroke.setStroke()
    strokePath.lineWidth = 0.75
    strokePath.stroke()
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class ThumbnailBadgeView: NSView {
  let label = NSTextField(labelWithString: "")
  var dotColor: NSColor = .systemGreen { didSet { needsDisplay = true } }
  override var isFlipped: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    label.font = .systemFont(ofSize: 10.5, weight: .semibold)
    label.textColor = .white
    addSubview(label)
  }

  required init?(coder: NSCoder) { nil }

  var preferredWidth: CGFloat {
    let font = label.font ?? NSFont.systemFont(ofSize: 10.5, weight: .semibold)
    return ceil((label.stringValue as NSString).size(withAttributes: [.font: font]).width) + 28
  }

  override func layout() {
    super.layout()
    label.frame = NSRect(x: 18, y: 2.5, width: max(0, bounds.width - 24), height: 15)
  }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let r = rect.height / 2
    let path = NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r)
    NSColor(srgbRed: 0.05, green: 0.06, blue: 0.085, alpha: 0.76).setFill()
    path.fill()
    NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.18).setStroke()
    path.lineWidth = 0.75
    path.stroke()
    let dot = NSRect(x: 8, y: floor((bounds.height - 6) / 2), width: 6, height: 6)
    dotColor.setFill()
    NSBezierPath(ovalIn: dot).fill()
  }
}

@MainActor
private final class CardHoverPillView: NSView {
  override var isFlipped: Bool { true }
  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let path = NSBezierPath(roundedRect: rect, xRadius: 9, yRadius: 9)
    NSGraphicsContext.saveGraphicsState()
    let shadow = NSShadow()
    shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.35)
    shadow.shadowOffset = NSSize(width: 0, height: -2)
    shadow.shadowBlurRadius = 8
    shadow.set()
    NSColor(srgbRed: 0.06, green: 0.07, blue: 0.095, alpha: 0.84).setFill()
    path.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.20).setStroke()
    path.lineWidth = 0.75
    path.stroke()
  }
}

@MainActor
final class ThemeCardView: NSView {
  let artwork = LibraryWallpaperView()
  let name = NSTextField(wrappingLabelWithString: "")
  let authorLabel = NSTextField(labelWithString: "")
  let missingLabel = NSTextField(wrappingLabelWithString: "")
  let badge = ThumbnailBadgeView()
  private let hoverBar = CardHoverPillView()
  let hoverPreviewButton = MacPushButton()
  let hoverDivider = NSView()
  let hoverPrimaryButton = MacPushButton()
  var themeID = ""
  var contextMenuProvider: ((String) -> NSMenu?)?
  var onDoubleClick: ((String) -> Void)?
  var onQuickLook: ((String) -> Void)?
  var onQuickPrimary: ((String) -> Void)?
  var hoverActionsEnabled = true { didSet { updateHoverVisibility() } }
  var selected = false { didSet { updateTypography(); needsDisplay = true } }
  private var hovered = false { didSet { updateHoverVisibility(); needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?
  override var isFlipped: Bool { true }

  override init(frame: NSRect) {
    super.init(frame: frame)
    artwork.crops = true
    artwork.cornerRadius = 9
    artwork.setAccessibilityElement(false)
    name.maximumNumberOfLines = 2
    name.lineBreakMode = .byWordWrapping
    (name.cell as? NSTextFieldCell)?.truncatesLastVisibleLine = true
    authorLabel.font = .systemFont(ofSize: 11.5)
    authorLabel.textColor = .secondaryLabelColor
    authorLabel.lineBreakMode = .byTruncatingTail
    authorLabel.isHidden = true
    missingLabel.font = .systemFont(ofSize: 11.5)
    missingLabel.textColor = .secondaryLabelColor
    missingLabel.alignment = .center
    missingLabel.maximumNumberOfLines = 2
    missingLabel.isHidden = true

    hoverPreviewButton.kind = .cardPill
    hoverPreviewButton.symbolName = "eye"
    hoverPreviewButton.target = self
    hoverPreviewButton.action = #selector(triggerQuickLook)
    hoverPrimaryButton.kind = .cardPill
    hoverPrimaryButton.target = self
    hoverPrimaryButton.action = #selector(triggerQuickPrimary)
    hoverDivider.wantsLayer = true
    hoverDivider.layer?.backgroundColor = NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.22).cgColor
    hoverBar.addSubview(hoverPreviewButton)
    hoverBar.addSubview(hoverDivider)
    hoverBar.addSubview(hoverPrimaryButton)
    hoverBar.isHidden = true

    updateTypography()
    for view in [artwork, missingLabel, badge, hoverBar, name, authorLabel] { addSubview(view) }
  }

  required init?(coder: NSCoder) { nil }

  @objc private func triggerQuickLook() { onQuickLook?(themeID) }
  @objc private func triggerQuickPrimary() { onQuickPrimary?(themeID) }

  private func updateHoverVisibility() {
    hoverBar.isHidden = !hovered || !hoverActionsEnabled || !missingLabel.isHidden
    if !hoverBar.isHidden { needsLayout = true }
  }

  override func menu(for event: NSEvent) -> NSMenu? {
    contextMenuProvider?(themeID)
  }

  override func mouseDown(with event: NSEvent) {
    super.mouseDown(with: event)
    if event.clickCount == 2 {
      onDoubleClick?(themeID)
    }
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseEntered(with event: NSEvent) { hovered = true }
  override func mouseExited(with event: NSEvent) { hovered = false }

  private func updateTypography() {
    name.font = .systemFont(ofSize: 13, weight: selected ? .semibold : .medium)
    name.textColor = selected ? .labelColor : NativeStyle.secondaryCardTitle
  }

  private var artworkRect: NSRect {
    let inset: CGFloat = 5
    let width = max(0, bounds.width - inset * 2)
    return NSRect(x: inset, y: inset, width: width, height: floor(width * 0.60))
  }

  override func layout() {
    super.layout()
    let cover = artworkRect
    artwork.frame = cover
    missingLabel.frame = NSRect(x: cover.minX + 14, y: cover.midY + 14, width: max(0, cover.width - 28), height: 34)
    let badgeWidth = min(cover.width - 16, badge.preferredWidth)
    badge.frame = NSRect(x: cover.maxX - badgeWidth - 9, y: cover.minY + 9, width: badgeWidth, height: 20)

    let prevW = ceil(hoverPreviewButton.intrinsicContentSize.width)
    let primW = ceil(hoverPrimaryButton.intrinsicContentSize.width)
    let pillW = min(cover.width - 20, prevW + 1 + primW + 14)
    let pillH: CGFloat = 30
    hoverBar.frame = NSRect(x: cover.minX + floor((cover.width - pillW) / 2),
                            y: cover.maxY - pillH - 10,
                            width: pillW, height: pillH)
    hoverPreviewButton.frame = NSRect(x: 4, y: 3, width: prevW, height: 24)
    hoverDivider.frame = NSRect(x: hoverPreviewButton.frame.maxX + 3, y: 8, width: 1, height: 14)
    hoverPrimaryButton.frame = NSRect(x: hoverDivider.frame.maxX + 3, y: 3,
                                      width: max(48, pillW - hoverDivider.frame.maxX - 7), height: 24)

    let hasAuthor = !authorLabel.isHidden && !authorLabel.stringValue.isEmpty
    name.maximumNumberOfLines = hasAuthor ? 1 : 2
    name.frame = NSRect(x: 7, y: cover.maxY + 9, width: max(0, bounds.width - 14), height: hasAuthor ? 18 : 36)
    authorLabel.frame = NSRect(x: 7, y: cover.maxY + 28, width: max(0, bounds.width - 14), height: 15)
  }

  override func draw(_ dirtyRect: NSRect) {
    let cover = artworkRect
    guard cover.width > 0, cover.height > 0 else { return }
    let dark = NativeStyle.isDark(effectiveAppearance)
    if !dark {
      NSGraphicsContext.saveGraphicsState()
      let shadow = NSShadow()
      shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: selected ? 0.14 : (hovered ? 0.13 : 0.08))
      shadow.shadowOffset = NSSize(width: 0, height: -2)
      shadow.shadowBlurRadius = selected || hovered ? 10 : 6
      shadow.set()
      NSColor.black.withAlphaComponent(0.01).setFill()
      NSBezierPath(roundedRect: cover, xRadius: 9, yRadius: 9).fill()
      NSGraphicsContext.restoreGraphicsState()
    }
    if selected {
      let ringRect = cover.insetBy(dx: -3, dy: -3)
      let ringPath = NSBezierPath(roundedRect: ringRect, xRadius: 12, yRadius: 12)
      NSColor.controlAccentColor.setStroke()
      ringPath.lineWidth = 2.4
      ringPath.stroke()
    } else if hovered {
      let hoverRect = cover.insetBy(dx: -2, dy: -2)
      let hoverPath = NSBezierPath(roundedRect: hoverRect, xRadius: 11, yRadius: 11)
      (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.20)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.16)).setStroke()
      hoverPath.lineWidth = 1.2
      hoverPath.stroke()
    }
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class ThemeCardItem: NSCollectionViewItem {
  override func loadView() { view = ThemeCardView() }
  override var isSelected: Bool { didSet { (view as? ThemeCardView)?.selected = isSelected } }
}
