import AppKit
import DreamSkinCore
import UniformTypeIdentifiers

@MainActor
private final class CodexRegionMapView: NSView {
  enum Zone: Int, CaseIterable {
    case wallpaper = 0
    case sidebar = 1
    case messages = 2
    case composer = 3
    case menu = 4
  }

  var onSelectZone: ((Zone) -> Void)?
  var onHoverZone: ((Zone?) -> Void)?

  private var artwork: NSImage?
  private var draft = ThemeAppearanceValues()
  private var authoredTransparency: Double = 30
  private var chinese = false
  private var hoveredZone: Zone? {
    didSet {
      if hoveredZone != oldValue {
        onHoverZone?(hoveredZone)
        needsDisplay = true
      }
    }
  }
  private var selectedZone: Zone? { didSet { needsDisplay = true } }
  private var trackingAreaRef: NSTrackingArea?
  override var isFlipped: Bool { true }

  func update(artwork: NSImage?, draft: ThemeAppearanceValues, authoredTransparency: Double, chinese: Bool) {
    self.artwork = artwork
    self.draft = draft
    self.authoredTransparency = authoredTransparency
    self.chinese = chinese
    needsDisplay = true
  }

  func updateArtwork(_ artwork: NSImage?) {
    self.artwork = artwork
    needsDisplay = true
  }

  func highlightZone(_ zone: Zone?) {
    selectedZone = zone
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let existing = trackingAreaRef { removeTrackingArea(existing) }
    let area = NSTrackingArea(rect: bounds,
                              options: [.mouseEnteredAndExited, .mouseMoved, .activeInKeyWindow, .inVisibleRect],
                              owner: self, userInfo: nil)
    addTrackingArea(area)
    trackingAreaRef = area
  }

  override func mouseMoved(with event: NSEvent) {
    hoveredZone = zone(at: convert(event.locationInWindow, from: nil))
  }

  override func mouseExited(with event: NSEvent) {
    hoveredZone = nil
  }

  override func mouseDown(with event: NSEvent) {
    let hit = zone(at: convert(event.locationInWindow, from: nil))
    selectedZone = hit
    onSelectZone?(hit)
  }

  private var titlebarHeight: CGFloat { 20 }

  private func rect(for zone: Zone) -> NSRect {
    let w = bounds.width
    let top = titlebarHeight
    let bodyH = max(40, bounds.height - top)
    let pad: CGFloat = 7
    let gap: CGFloat = 6
    let sidebarW = floor(w * 0.28)
    let rightX = pad + sidebarW + gap
    let rightW = max(50, w - rightX - pad)
    let composerH: CGFloat = 30
    let menuW: CGFloat = min(64, floor(rightW * 0.40))
    switch zone {
    case .wallpaper:
      return NSRect(x: 0, y: top, width: w, height: bodyH)
    case .sidebar:
      return NSRect(x: pad, y: top + pad, width: sidebarW, height: max(20, bodyH - pad * 2))
    case .menu:
      return NSRect(x: rightX + rightW - menuW - 5, y: top + pad + 5, width: menuW, height: 26)
    case .messages:
      return NSRect(x: rightX, y: top + pad, width: rightW, height: max(24, bodyH - pad * 2 - composerH - gap))
    case .composer:
      return NSRect(x: rightX, y: top + bodyH - pad - composerH, width: rightW, height: composerH)
    }
  }

  private func zone(at point: NSPoint) -> Zone {
    if rect(for: .menu).contains(point) { return .menu }
    if rect(for: .composer).contains(point) { return .composer }
    if rect(for: .sidebar).contains(point) { return .sidebar }
    if rect(for: .messages).contains(point) { return .messages }
    return .wallpaper
  }

  private func parseHex(_ hex: String?, fallback: NSColor) -> NSColor {
    guard let hex, hex.hasPrefix("#"), hex.count == 7,
          let rgb = UInt32(hex.dropFirst(), radix: 16) else { return fallback }
    return NSColor(srgbRed: CGFloat((rgb >> 16) & 255) / 255,
                   green: CGFloat((rgb >> 8) & 255) / 255,
                   blue: CGFloat(rgb & 255) / 255, alpha: 1)
  }

  private func surfaceAlpha(for transparency: Double?) -> CGFloat {
    let base = draft.transparencyEnabled ? (draft.globalTransparency ?? authoredTransparency) : authoredTransparency
    let pct = draft.transparencyEnabled ? (transparency ?? base) : authoredTransparency
    return CGFloat(max(0.10, min(0.94, (100.0 - pct) / 100.0)))
  }

  override func draw(_ dirtyRect: NSRect) {
    let darkUI = NativeStyle.isDark(effectiveAppearance)
    let outerPath = NSBezierPath(roundedRect: bounds, xRadius: 10, yRadius: 10)
    if !darkUI {
      NSGraphicsContext.saveGraphicsState()
      let shadow = NSShadow()
      shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.14)
      shadow.shadowOffset = NSSize(width: 0, height: -2)
      shadow.shadowBlurRadius = 8
      shadow.set()
      NSColor.black.withAlphaComponent(0.01).setFill()
      outerPath.fill()
      NSGraphicsContext.restoreGraphicsState()
    }

    let clip = NSBezierPath(roundedRect: bounds, xRadius: 10, yRadius: 10)
    NSGraphicsContext.saveGraphicsState()
    clip.addClip()

    let isLightShell = draft.shell == "light"
    let titlebarRect = NSRect(x: 0, y: 0, width: bounds.width, height: titlebarHeight)
    (isLightShell
      ? NSColor(srgbRed: 0.94, green: 0.945, blue: 0.955, alpha: 1)
      : NSColor(srgbRed: 0.12, green: 0.128, blue: 0.148, alpha: 1)).setFill()
    titlebarRect.fill()

    // Subtle monochrome diagram header — explicitly labeled as a simulated schematic, never a live Codex window
    let dotColor = isLightShell ? NSColor(srgbRed: 0.15, green: 0.16, blue: 0.20, alpha: 0.24)
      : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.24)
    for idx in 0..<3 {
      dotColor.setFill()
      NSBezierPath(ovalIn: NSRect(x: 7 + CGFloat(idx) * 8, y: 7.5, width: 5, height: 5)).fill()
    }
    let barTitleFont = NSFont.systemFont(ofSize: 9, weight: .medium)
    let barTitleInk = isLightShell ? NSColor(srgbRed: 0.15, green: 0.16, blue: 0.20, alpha: 0.72)
      : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.68)
    let barPara = NSMutableParagraphStyle()
    barPara.alignment = .right
    let barTitle = NSAttributedString(string: chinese ? "效果示意（模拟）" : "Simulated schematic", attributes: [
      .font: barTitleFont, .foregroundColor: barTitleInk, .paragraphStyle: barPara
    ])
    barTitle.draw(in: NSRect(x: 34, y: 4.5, width: max(0, bounds.width - 42), height: 11))
    (isLightShell ? NSColor.black.withAlphaComponent(0.08) : NSColor.white.withAlphaComponent(0.08)).setFill()
    NSRect(x: 0, y: titlebarHeight - 1, width: bounds.width, height: 1).fill()

    let bodyRect = rect(for: .wallpaper)
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(rect: bodyRect).addClip()
    NativeStyle.wallpaperMatte.setFill()
    bodyRect.fill()
    if let artwork, artwork.size.width > 0, artwork.size.height > 0 {
      NSGraphicsContext.current?.imageInterpolation = .high
      let ratio = max(bodyRect.width / artwork.size.width, bodyRect.height / artwork.size.height)
      let size = NSSize(width: artwork.size.width * ratio, height: artwork.size.height * ratio)
      artwork.draw(in: NSRect(x: bodyRect.minX + (bodyRect.width - size.width) / 2,
                              y: bodyRect.minY + (bodyRect.height - size.height) / 2,
                              width: size.width, height: size.height),
                   from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    }

    let tintColor = parseHex(draft.overlayColor, fallback: isLightShell ? .white : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 1))
    let tintAlpha = CGFloat(min(0.82, max(0, (draft.overlayOpacity ?? (draft.overlayColor != nil ? 35 : 14)) / 100.0)))
    tintColor.withAlphaComponent(tintAlpha).setFill()
    bodyRect.fill()
    NSGraphicsContext.restoreGraphicsState()

    let baseSurface = isLightShell
      ? NSColor(srgbRed: 0.96, green: 0.97, blue: 0.985, alpha: 1)
      : NSColor(srgbRed: 0.10, green: 0.11, blue: 0.14, alpha: 1)
    let textInk = parseHex(draft.textColor, fallback: isLightShell
      ? NSColor(srgbRed: 0.10, green: 0.11, blue: 0.14, alpha: 0.92)
      : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.92))
    let mutedInk = parseHex(draft.mutedColor, fallback: textInk.withAlphaComponent(0.55))
    let accentInk = parseHex(draft.accentColor, fallback: .controlAccentColor)
    let borderAlpha = CGFloat(max(0.20, min(0.88, (draft.borderOpacity ?? 26) / 100.0)))
    let defaultBorder = (isLightShell ? NSColor.black : NSColor.white).withAlphaComponent(borderAlpha * 0.55)

    func drawZone(_ zone: Zone, fill: NSColor, title: String) {
      let r = rect(for: zone)
      let path = NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6)
      fill.setFill()
      path.fill()
      let active = hoveredZone == zone || selectedZone == zone
      if active {
        NSColor.controlAccentColor.withAlphaComponent(0.16).setFill()
        path.fill()
      }
      (active ? NSColor.controlAccentColor : defaultBorder).setStroke()
      path.lineWidth = active ? 1.6 : 0.75
      path.stroke()

      let font = NSFont.systemFont(ofSize: 9.5, weight: active ? .semibold : .medium)
      let paragraph = NSMutableParagraphStyle()
      paragraph.lineBreakMode = .byTruncatingTail
      let attr = NSAttributedString(string: title, attributes: [
        .font: font, .foregroundColor: textInk.withAlphaComponent(active ? 1.0 : 0.88), .paragraphStyle: paragraph
      ])
      attr.draw(in: NSRect(x: r.minX + 6, y: r.minY + 4, width: max(0, r.width - 12), height: 12))
    }

    drawZone(.sidebar, fill: baseSurface.withAlphaComponent(surfaceAlpha(for: draft.sidebar)),
             title: chinese ? "左侧栏" : "Sidebar")
    let sideR = rect(for: .sidebar)
    accentInk.withAlphaComponent(0.86).setFill()
    NSBezierPath(roundedRect: NSRect(x: sideR.minX + 6, y: sideR.minY + 23, width: max(14, sideR.width - 14), height: 7),
                 xRadius: 3.5, yRadius: 3.5).fill()
    textInk.withAlphaComponent(0.32).setFill()
    NSBezierPath(roundedRect: NSRect(x: sideR.minX + 6, y: sideR.minY + 36, width: max(12, sideR.width - 20), height: 4),
                 xRadius: 2, yRadius: 2).fill()
    mutedInk.withAlphaComponent(0.28).setFill()
    NSBezierPath(roundedRect: NSRect(x: sideR.minX + 6, y: sideR.minY + 45, width: max(10, sideR.width - 26), height: 3.5),
                 xRadius: 1.75, yRadius: 1.75).fill()
    mutedInk.withAlphaComponent(0.22).setFill()
    NSBezierPath(roundedRect: NSRect(x: sideR.minX + 6, y: sideR.minY + 54, width: max(12, sideR.width - 18), height: 3.5),
                 xRadius: 1.75, yRadius: 1.75).fill()

    drawZone(.messages, fill: baseSurface.withAlphaComponent(surfaceAlpha(for: draft.message)),
             title: chinese ? "会话卡片" : "Cards")
    let msgR = rect(for: .messages)
    textInk.withAlphaComponent(0.46).setFill()
    NSBezierPath(roundedRect: NSRect(x: msgR.minX + 6, y: msgR.minY + 23, width: min(76, max(24, msgR.width - 78)), height: 4),
                 xRadius: 2, yRadius: 2).fill()
    mutedInk.withAlphaComponent(0.35).setFill()
    NSBezierPath(roundedRect: NSRect(x: msgR.minX + 6, y: msgR.minY + 31, width: min(56, max(18, msgR.width - 92)), height: 3.5),
                 xRadius: 1.75, yRadius: 1.75).fill()
    textInk.withAlphaComponent(0.30).setFill()
    NSBezierPath(roundedRect: NSRect(x: msgR.minX + 6, y: msgR.minY + 43, width: min(92, max(28, msgR.width - 42)), height: 4),
                 xRadius: 2, yRadius: 2).fill()
    mutedInk.withAlphaComponent(0.26).setFill()
    NSBezierPath(roundedRect: NSRect(x: msgR.minX + 6, y: msgR.minY + 51, width: min(68, max(22, msgR.width - 68)), height: 3.5),
                 xRadius: 1.75, yRadius: 1.75).fill()

    let menuBase = parseHex(draft.menuColor, fallback: baseSurface)
    let menuAlpha = CGFloat(max(0.18, min(0.95, (100.0 - (draft.menuTransparency ?? 28)) / 100.0)))
    drawZone(.menu, fill: menuBase.withAlphaComponent(menuAlpha), title: chinese ? "菜单" : "Menu")
    let menuR = rect(for: .menu)
    mutedInk.withAlphaComponent(0.35).setFill()
    NSBezierPath(roundedRect: NSRect(x: menuR.minX + 6, y: menuR.minY + 18, width: max(12, menuR.width - 16), height: 2.5),
                 xRadius: 1.25, yRadius: 1.25).fill()

    let compBase = parseHex(draft.composerColor, fallback: baseSurface)
    drawZone(.composer, fill: compBase.withAlphaComponent(surfaceAlpha(for: draft.composer)),
             title: chinese ? "输入框" : "Input")
    let compR = rect(for: .composer)
    let caretInk = parseHex(draft.caretColor, fallback: accentInk)
    caretInk.setFill()
    NSRect(x: compR.maxX - 24, y: compR.minY + 9, width: 1.5, height: 12).fill()
    accentInk.setFill()
    NSBezierPath(ovalIn: NSRect(x: compR.maxX - 16, y: compR.minY + 10, width: 9, height: 9)).fill()

    NSGraphicsContext.restoreGraphicsState()

    let borderPath = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5), xRadius: 9.5, yRadius: 9.5)
    let wallActive = hoveredZone == .wallpaper || selectedZone == .wallpaper
    (wallActive ? NSColor.controlAccentColor : NativeStyle.artworkStroke).setStroke()
    borderPath.lineWidth = wallActive ? 1.6 : 0.75
    borderPath.stroke()
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
private final class SectionTabBarView: NSView {
  var onSelect: ((Int) -> Void)?
  private var buttons: [NSButton] = []
  private var activeIndex = 0 { didSet { needsDisplay = true; updateButtonStyles() } }
  override var isFlipped: Bool { true }

  init(count: Int) {
    super.init(frame: .zero)
    for idx in 0..<count {
      let btn = NSButton(title: "", target: nil, action: nil)
      btn.isBordered = false
      btn.focusRingType = .exterior
      btn.tag = idx
      btn.target = self
      btn.action = #selector(tapTab(_:))
      addSubview(btn)
      buttons.append(btn)
    }
  }

  required init?(coder: NSCoder) { nil }

  func setTitles(_ titles: [String]) {
    for (idx, title) in titles.enumerated() where buttons.indices.contains(idx) {
      buttons[idx].title = title
    }
    updateButtonStyles()
    needsLayout = true
    needsDisplay = true
  }

  func setActive(_ index: Int) {
    guard buttons.indices.contains(index) else { return }
    activeIndex = index
  }

  var preferredWidth: CGFloat {
    let font = NSFont.systemFont(ofSize: 12, weight: .medium)
    let widths = buttons.map { ceil(($0.title as NSString).size(withAttributes: [.font: font]).width) + 18 }
    return widths.reduce(4, +)
  }

  override func layout() {
    super.layout()
    let font = NSFont.systemFont(ofSize: 12, weight: .medium)
    let rawWidths = buttons.map { max(48, ceil(($0.title as NSString).size(withAttributes: [.font: font]).width) + 16) }
    let sum = rawWidths.reduce(0, +)
    let avail = max(120, bounds.width - 4)
    let scale = sum > avail ? (avail / sum) : 1
    var x: CGFloat = 2
    for (idx, btn) in buttons.enumerated() {
      let w = idx == buttons.count - 1 ? max(36, bounds.width - 2 - x) : floor(rawWidths[idx] * scale)
      btn.frame = NSRect(x: x, y: 2, width: w, height: max(20, bounds.height - 4))
      x += w
    }
  }

  private func updateButtonStyles() {
    let dark = NativeStyle.isDark(effectiveAppearance)
    for (idx, btn) in buttons.enumerated() {
      let active = idx == activeIndex
      let font = NSFont.systemFont(ofSize: 12, weight: active ? .semibold : .regular)
      let ink: NSColor = active
        ? (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.96) : NSColor(srgbRed: 0.06, green: 0.07, blue: 0.10, alpha: 0.96))
        : (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.64) : NSColor(srgbRed: 0.08, green: 0.09, blue: 0.12, alpha: 0.62))
      let para = NSMutableParagraphStyle()
      para.alignment = .center
      para.lineBreakMode = .byTruncatingTail
      btn.attributedTitle = NSAttributedString(string: btn.title, attributes: [
        .font: font, .foregroundColor: ink, .paragraphStyle: para
      ])
    }
  }

  override func draw(_ dirtyRect: NSRect) {
    let dark = NativeStyle.isDark(effectiveAppearance)
    let track = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5), xRadius: 7, yRadius: 7)
    (dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.06)
      : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.055)).setFill()
    track.fill()

    if buttons.indices.contains(activeIndex) {
      let pillRect = buttons[activeIndex].frame
      let pillPath = NSBezierPath(roundedRect: pillRect, xRadius: 5.5, yRadius: 5.5)
      if dark {
        NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.16).setFill()
        pillPath.fill()
      } else {
        NSGraphicsContext.saveGraphicsState()
        let shadow = NSShadow()
        shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.09)
        shadow.shadowOffset = NSSize(width: 0, height: -0.75)
        shadow.shadowBlurRadius = 2
        shadow.set()
        NSColor.white.setFill()
        pillPath.fill()
        NSGraphicsContext.restoreGraphicsState()
      }
    }
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    updateButtonStyles()
    needsDisplay = true
  }

  @objc private func tapTab(_ sender: NSButton) {
    activeIndex = sender.tag
    onSelect?(sender.tag)
  }
}

@MainActor
private final class AppearanceStatusBannerView: NSView {
  enum Severity { case info, warning, error }
  var severity: Severity = .info { didSet { needsDisplay = true } }
  let label = NSTextField(wrappingLabelWithString: "")
  let primaryAction = MacPushButton()
  let secondaryAction = MacPushButton()
  override var isFlipped: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    label.font = .systemFont(ofSize: 12, weight: .medium)
    label.maximumNumberOfLines = 2
    label.lineBreakMode = .byWordWrapping
    primaryAction.kind = .compactSecondary
    secondaryAction.kind = .compactSecondary
    primaryAction.isHidden = true
    secondaryAction.isHidden = true
    for v in [label, primaryAction, secondaryAction] { addSubview(v) }
  }

  required init?(coder: NSCoder) { nil }

  override func layout() {
    super.layout()
    let pad: CGFloat = 18
    var right = bounds.width - pad
    for btn in [secondaryAction, primaryAction] where !btn.isHidden {
      let bw = max(72, ceil(btn.intrinsicContentSize.width))
      btn.frame = NSRect(x: right - bw, y: floor((bounds.height - 24) / 2), width: bw, height: 24)
      right = btn.frame.minX - 6
    }
    let textW = max(120, right - pad - 6)
    let measured = NSAttributedString(
      string: label.stringValue,
      attributes: [.font: label.font ?? NSFont.systemFont(ofSize: 12, weight: .medium)]
    ).boundingRect(with: NSSize(width: textW, height: 36), options: [.usesLineFragmentOrigin, .usesFontLeading])
    let textH = min(34, max(16, ceil(measured.height)))
    label.frame = NSRect(x: pad, y: floor((bounds.height - textH) / 2), width: textW, height: textH)
  }

  override func draw(_ dirtyRect: NSRect) {
    let dark = NativeStyle.isDark(effectiveAppearance)
    let fill: NSColor
    switch severity {
    case .error:
      fill = NSColor.systemRed.withAlphaComponent(dark ? 0.16 : 0.08)
    case .warning:
      fill = NSColor.systemOrange.withAlphaComponent(dark ? 0.16 : 0.09)
    case .info:
      fill = dark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.045)
        : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.03)
    }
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
private final class SettingsGroupCardView: NSView {
  var rowDividerYs: [CGFloat] = [] { didSet { needsDisplay = true } }
  var highlighted = false { didSet { needsDisplay = true } }
  override var isFlipped: Bool { true }

  override func draw(_ dirtyRect: NSRect) {
    let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
    guard rect.width > 0, rect.height > 0 else { return }
    let dark = NativeStyle.isDark(effectiveAppearance)
    let path = NSBezierPath(roundedRect: rect, xRadius: 10, yRadius: 10)
    if !dark {
      NSGraphicsContext.saveGraphicsState()
      let shadow = NSShadow()
      shadow.shadowColor = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.045)
      shadow.shadowOffset = NSSize(width: 0, height: -1)
      shadow.shadowBlurRadius = 3
      shadow.set()
      NativeStyle.cardSurface.setFill()
      path.fill()
      NSGraphicsContext.restoreGraphicsState()
    } else {
      NativeStyle.cardSurface.setFill()
      path.fill()
    }

    let strokeColor = highlighted ? NSColor.controlAccentColor.withAlphaComponent(0.75) : NativeStyle.hairline
    strokeColor.setStroke()
    path.lineWidth = highlighted ? 1.5 : 0.75
    path.stroke()

    NativeStyle.innerHairline.setFill()
    for y in rowDividerYs {
      NSRect(x: 16, y: y, width: max(0, bounds.width - 32), height: 1).fill()
    }
  }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    needsDisplay = true
  }
}

@MainActor
final class PerThemeAppearanceView: NSView, NSTextFieldDelegate {
  private final class FormDoc: NSView { override var isFlipped: Bool { true } }

  private enum Choice: Equatable {
    case custom
    case preset(String)
    case profile(String)
  }

  private struct ColorControl {
    let key: WritableKeyPath<ThemeAppearanceValues, String?>
    let defaultHex: String
    let en: String
    let zh: String
    let cardIndex: Int
    let rowIndex: Int
    let toggle: NSButton
    let hexLabel: NSTextField
    let well: NSColorWell
  }

  private struct NumberControl {
    let read: (ThemeAppearanceValues) -> Double?
    let write: (inout ThemeAppearanceValues, Double?) -> Void
    let defaultValue: Double
    let isArea: Bool
    let keepsTransparency: Bool
    let unit: String
    let en: String
    let zh: String
    let cardIndex: Int
    let rowIndex: Int
    let label: NSTextField
    let slider: NSSlider
    let input: NSTextField
    let unitLabel: NSTextField
  }

  var onPreview: ((String, ThemeAppearanceValues) throws -> Void)?
  var onSave: ((String, ThemeAppearanceValues, String?, [String: ThemeAppearanceValues], String?) throws -> Void)?
  var onPreviewSafeCSSAsync: ((String, String, @escaping (Result<Void, Error>) -> Void) -> Void)?
  var onSetPickModeAsync: ((String, Bool, @escaping (Result<Void, Error>) -> Void) -> Void)?
  var onHighlightPart: ((String, SafeCSSPart?) -> Void)?
  var onCopyToTheme: ((String, ThemeAppearanceValues, String) throws -> Void)?
  var onReloadLatest: ((String) -> Void)?
  var onExportZIP: ((String) -> Void)?
  var onDirtyChanged: ((Bool) -> Void)?
  var onConnectionStateChanged: ((ThemeAppearanceConnectionState) -> Void)?
  var confirmSheetPresenter: ((NSAlert, @escaping (NSApplication.ModalResponse) -> Void) -> Void)?

  private let ribbon = ContentPaneView()
  private let sectionTabs = SectionTabBarView(count: 5)
  private let profileLabel = NSTextField(labelWithString: "")
  private let profilePicker = NSPopUpButton()
  private let saveAsButton = MacPushButton()
  private let profileMenuButton = MacMenuPopUpButton(frame: .zero, pullsDown: true)

  private let statusBanner = AppearanceStatusBannerView()

  private let scrollBackdrop = ContentPaneView()
  private let scroll = NSScrollView()
  private let doc = FormDoc()

  private let schematicCard = SettingsGroupCardView()
  private let regionMap = CodexRegionMapView()
  private let schematicTitle = NSTextField(labelWithString: "")
  private let schematicHint = NSTextField(wrappingLabelWithString: "")
  private let schematicSummary = NSTextField(labelWithString: "")

  private var groupCards: [SettingsGroupCardView] = []
  private var sectionHeaders: [(NSTextField, String, String)] = []
  private var sectionOffsets: [CGFloat] = []
  private var cardRowCounts: [Int] = [0, 0, 0, 0]
  private let shellLabel = NSTextField(labelWithString: "")
  private let shellPicker = NSPopUpButton()
  private let transparencyToggle = NSButton(checkboxWithTitle: "", target: nil, action: nil)
  private let followThemeToggle = NSButton(checkboxWithTitle: "", target: nil, action: nil)
  private var colorRows: [ColorControl] = []
  private var numberRows: [NumberControl] = []
  private let partSectionHeading = NSTextField(labelWithString: "")
  private let partInspectorCard = PartStyleInspectorCardView()
  private var draftSafeCSS = ""
  private var pickModeActive = false
  private var pendingStartPickOnLive = false

  private let footer = ContentPaneView()
  private let exportButton = MacPushButton()
  private let statusLabel = NSTextField(labelWithString: "")
  private let revertButton = MacPushButton()
  private let saveButton = MacPushButton()

  private var chinese = false
  private var busy = false
  private var themeID = ""
  private var themeDisplayName = ""
  private var artworkImage: NSImage?
  private var otherThemes: [SavedThemeOption] = []
  private var initialData: ThemeAppearanceWorkspaceData?
  private var draft = ThemeAppearanceValues()
  private var selectedProfile: String?
  private var profiles: [String: ThemeAppearanceValues] = [:]
  private var presets: [String: ThemeAppearanceValues] = [:]
  private var authoredTransparency: Double = 30
  private var isLiveTarget = false
  private var offlineReason: String?
  private var canOpenCodex = false
  var onOpenCodex: (() -> Void)?
  var onPreviewAsync: ((String, ThemeAppearanceValues, @escaping (Result<Void, Error>) -> Void) -> Void)?
  private var previewGeneration = 0
  private var previewPending = false
  private var canEditInCodex = false
  private var connectionState: ThemeAppearanceConnectionState = .disconnected
  private var persistentBannerMessage: (severity: AppearanceStatusBannerView.Severity, message: String, canRetrySave: Bool, canReload: Bool)?
  private var suppressEditing = false

  override var isFlipped: Bool { true }

  override init(frame frameRect: NSRect) {
    super.init(frame: frameRect)
    build()
  }

  required init?(coder: NSCoder) { nil }

  private func build() {
    ribbon.bottomHairline = true
    ribbon.fill = NativeStyle.barFill

    sectionTabs.onSelect = { [weak self] idx in self?.scrollToSection(idx) }
    profileLabel.font = .systemFont(ofSize: 12)
    profileLabel.textColor = .secondaryLabelColor
    profilePicker.controlSize = .regular
    profilePicker.target = self
    profilePicker.action = #selector(selectProfileItem(_:))
    profilePicker.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-profile")
    profilePicker.setAccessibilityIdentifier("theme-library.appearance-profile")

    saveAsButton.kind = .compactSecondary
    saveAsButton.target = self
    saveAsButton.action = #selector(saveAsNewProfile)
    saveAsButton.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-save-as")
    saveAsButton.setAccessibilityIdentifier("theme-library.appearance-save-as")

    profileMenuButton.symbolName = "ellipsis"
    profileMenuButton.drawsChrome = true
    profileMenuButton.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-profile-menu")
    profileMenuButton.setAccessibilityIdentifier("theme-library.appearance-profile-menu")

    for view in [sectionTabs, profileLabel, profilePicker, saveAsButton, profileMenuButton] {
      ribbon.addSubview(view)
    }
    addSubview(ribbon)

    statusBanner.isHidden = true
    statusBanner.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-banner")
    statusBanner.setAccessibilityIdentifier("theme-library.appearance-banner")
    statusBanner.primaryAction.target = self
    statusBanner.primaryAction.action = #selector(retrySaveFromBanner)
    statusBanner.primaryAction.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-retry")
    statusBanner.primaryAction.setAccessibilityIdentifier("theme-library.appearance-retry")
    statusBanner.secondaryAction.target = self
    statusBanner.secondaryAction.action = #selector(reloadLatestFromBanner)
    statusBanner.secondaryAction.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-reload")
    statusBanner.secondaryAction.setAccessibilityIdentifier("theme-library.appearance-reload")
    addSubview(statusBanner)

    scrollBackdrop.fill = NativeStyle.canvasSurface
    addSubview(scrollBackdrop)

    scroll.drawsBackground = false
    scroll.hasVerticalScroller = true
    scroll.autohidesScrollers = true
    scroll.documentView = doc
    scrollBackdrop.addSubview(scroll)

    buildControls()

    footer.topHairline = true
    footer.fill = NativeStyle.barFill
    exportButton.kind = .secondary
    exportButton.symbolName = "square.and.arrow.up"
    exportButton.target = self
    exportButton.action = #selector(triggerExport)
    exportButton.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-export")
    exportButton.setAccessibilityIdentifier("theme-library.appearance-export")
    statusLabel.font = .systemFont(ofSize: 11.5)
    statusLabel.textColor = .secondaryLabelColor
    statusLabel.lineBreakMode = .byTruncatingTail
    revertButton.kind = .secondary
    revertButton.target = self
    revertButton.action = #selector(revertChanges)
    revertButton.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-revert")
    revertButton.setAccessibilityIdentifier("theme-library.appearance-revert")
    saveButton.kind = .primary
    saveButton.target = self
    saveButton.action = #selector(saveChanges)
    saveButton.keyEquivalent = "s"
    saveButton.keyEquivalentModifierMask = [.command]
    saveButton.identifier = NSUserInterfaceItemIdentifier("theme-library.appearance-save")
    saveButton.setAccessibilityIdentifier("theme-library.appearance-save")
    for view in [exportButton, statusLabel, revertButton, saveButton] { footer.addSubview(view) }
    addSubview(footer)
  }

  private func buildControls() {
    let sectionSpecs: [(String, String)] = [
      ("Wallpaper & Tint", "壁纸与遮罩"),
      ("Colors & Shell", "深浅外观与文字配色"),
      ("Glass, Blur & Borders", "输入框、菜单毛玻璃与边框"),
      ("Per-Area Transparency", "各区域独立透明度")
    ]
    for (en, zh) in sectionSpecs {
      let heading = NSTextField(labelWithString: en)
      heading.font = .systemFont(ofSize: 12, weight: .semibold)
      heading.textColor = .secondaryLabelColor
      doc.addSubview(heading)
      sectionHeaders.append((heading, en, zh))

      let card = SettingsGroupCardView()
      doc.addSubview(card)
      groupCards.append(card)
    }

    func addColor(card: Int, key: WritableKeyPath<ThemeAppearanceValues, String?>, en: String, zh: String, hex: String) {
      let rowIndex = cardRowCounts[card]
      cardRowCounts[card] += 1
      let toggle = NSButton(checkboxWithTitle: en, target: self, action: #selector(changeColor(_:)))
      toggle.font = .systemFont(ofSize: 12.5)
      toggle.tag = colorRows.count
      groupCards[card].addSubview(toggle)

      let hexLabel = NSTextField(labelWithString: "Theme")
      hexLabel.font = .monospacedDigitSystemFont(ofSize: 11, weight: .regular)
      hexLabel.textColor = .tertiaryLabelColor
      hexLabel.alignment = .right
      groupCards[card].addSubview(hexLabel)

      let well = NSColorWell()
      well.colorWellStyle = .minimal
      if #available(macOS 14.0, *) { well.supportsAlpha = false }
      well.color = Self.parseHex(hex)
      well.isEnabled = false
      well.target = self
      well.action = #selector(changeColor(_:))
      well.tag = colorRows.count
      groupCards[card].addSubview(well)

      colorRows.append(ColorControl(key: key, defaultHex: hex, en: en, zh: zh, cardIndex: card, rowIndex: rowIndex,
                                    toggle: toggle, hexLabel: hexLabel, well: well))
    }

    func addNumber(card: Int, en: String, zh: String, unit: String, max: Double, fallback: Double, isArea: Bool, min: Double = 0,
                   keepsTransparency: Bool = false,
                   read: @escaping (ThemeAppearanceValues) -> Double?,
                   write: @escaping (inout ThemeAppearanceValues, Double?) -> Void) {
      let rowIndex = cardRowCounts[card]
      cardRowCounts[card] += 1
      let label = NSTextField(labelWithString: en)
      label.font = .systemFont(ofSize: 12.5)
      label.lineBreakMode = .byTruncatingTail
      groupCards[card].addSubview(label)

      let slider = NSSlider(value: fallback, minValue: min, maxValue: max, target: self, action: #selector(changeSlider(_:)))
      slider.isContinuous = true
      slider.tag = numberRows.count
      groupCards[card].addSubview(slider)

      let input = NSTextField()
      input.font = .monospacedDigitSystemFont(ofSize: 12, weight: .regular)
      input.alignment = .right
      input.placeholderString = String(Int(fallback))
      input.tag = numberRows.count
      input.delegate = self
      groupCards[card].addSubview(input)

      let unitLabel = NSTextField(labelWithString: unit)
      unitLabel.font = .monospacedDigitSystemFont(ofSize: 11, weight: .regular)
      unitLabel.textColor = .tertiaryLabelColor
      groupCards[card].addSubview(unitLabel)

      numberRows.append(NumberControl(read: read, write: write, defaultValue: fallback, isArea: isArea,
                                      keepsTransparency: isArea || keepsTransparency, unit: unit, en: en, zh: zh,
                                      cardIndex: card, rowIndex: rowIndex,
                                      label: label, slider: slider, input: input, unitLabel: unitLabel))
    }

    // Section 0: Wallpaper & Tint
    addColor(card: 0, key: \.overlayColor, en: "Tint color", zh: "壁纸遮罩颜色", hex: "#20232B")
    addNumber(card: 0, en: "Tint strength", zh: "壁纸遮罩浓度", unit: "%", max: 100, fallback: 35, isArea: false,
              read: { $0.overlayOpacity }, write: { $0.overlayOpacity = $1 })

    addNumber(card: 0, en: "Horizontal position", zh: "壁纸水平位置", unit: "%", max: 100, fallback: 50, isArea: false,
              read: { $0.imageFocusX }, write: { $0.imageFocusX = $1 })
    addNumber(card: 0, en: "Vertical position", zh: "壁纸垂直位置", unit: "%", max: 100, fallback: 50, isArea: false,
              read: { $0.imageFocusY }, write: { $0.imageFocusY = $1 })
    addNumber(card: 0, en: "Wallpaper zoom", zh: "壁纸缩放", unit: "%", max: 200, fallback: 100, isArea: false, min: 100,
              read: { $0.imageZoom }, write: { $0.imageZoom = $1 })

    // Section 1: Colors & Shell
    cardRowCounts[1] += 1 // row 0 reserved for shellPicker
    shellLabel.font = .systemFont(ofSize: 12.5)
    groupCards[1].addSubview(shellLabel)
    shellPicker.target = self
    shellPicker.action = #selector(changeShell)
    groupCards[1].addSubview(shellPicker)
    addColor(card: 1, key: \.textColor, en: "Main text & icons", zh: "主要文字和图标", hex: "#F4F5F7")
    addColor(card: 1, key: \.mutedColor, en: "Secondary text & timestamps", zh: "次要文字和时间戳", hex: "#D3D6DE")
    addColor(card: 1, key: \.accentColor, en: "Accent color", zh: "强调色", hex: "#A3E635")
    addColor(card: 1, key: \.caretColor, en: "Input caret color", zh: "输入光标颜色", hex: "#F4F5F7")

    // Section 2: Glass, Blur & Borders
    addColor(card: 2, key: \.composerColor, en: "Input box color", zh: "输入框底色", hex: "#20232B")
    addNumber(card: 2, en: "Input box blur", zh: "输入框模糊", unit: "px", max: 60, fallback: 0, isArea: false,
              read: { $0.composerBlur }, write: { $0.composerBlur = $1 })
    addColor(card: 2, key: \.menuColor, en: "Menu surface color", zh: "弹出菜单底色", hex: "#20232B")
    addNumber(card: 2, en: "Menu transparency", zh: "弹出菜单透明度", unit: "%", max: 100, fallback: 30, isArea: false,
              keepsTransparency: true, read: { $0.menuTransparency }, write: { $0.menuTransparency = $1 })
    addNumber(card: 2, en: "Menu blur", zh: "弹出菜单模糊", unit: "px", max: 60, fallback: 0, isArea: false,
              read: { $0.menuBlur }, write: { $0.menuBlur = $1 })
    addNumber(card: 2, en: "Border strength", zh: "面板边框浓度", unit: "%", max: 100, fallback: 0, isArea: false,
              read: { $0.borderOpacity }, write: { $0.borderOpacity = $1 })

    // Section 3: Per-Area Transparency
    cardRowCounts[3] += 1 // row 0 reserved for transparency toggles
    transparencyToggle.font = .systemFont(ofSize: 12.5)
    transparencyToggle.target = self
    transparencyToggle.action = #selector(changeTransparencyMode)
    groupCards[3].addSubview(transparencyToggle)
    followThemeToggle.font = .systemFont(ofSize: 12.5)
    followThemeToggle.target = self
    followThemeToggle.action = #selector(changeTransparencyMode)
    groupCards[3].addSubview(followThemeToggle)

    addNumber(card: 3, en: "Global / other backgrounds", zh: "全局／其他背景", unit: "%", max: 100, fallback: 30, isArea: true,
              read: { $0.globalTransparency }, write: { $0.globalTransparency = $1 })
    addNumber(card: 3, en: "Left sidebar", zh: "左侧栏", unit: "%", max: 100, fallback: 30, isArea: true,
              read: { $0.sidebar }, write: { $0.sidebar = $1 })
    addNumber(card: 3, en: "Conversation card", zh: "会话卡片", unit: "%", max: 100, fallback: 30, isArea: true,
              read: { $0.message }, write: { $0.message = $1 })
    addNumber(card: 3, en: "Conversation card (focused)", zh: "会话卡片（选中）", unit: "%", max: 100, fallback: 30, isArea: true,
              read: { $0.messageFocused }, write: { $0.messageFocused = $1 })
    addNumber(card: 3, en: "Input box", zh: "输入框", unit: "%", max: 100, fallback: 30, isArea: true,
              read: { $0.composer }, write: { $0.composer = $1 })
    addNumber(card: 3, en: "Input box (focused)", zh: "输入框（选中）", unit: "%", max: 100, fallback: 30, isArea: true,
              read: { $0.composerFocused }, write: { $0.composerFocused = $1 })

    // Section 4: Per-Part Safe CSS Styles & Codex Picker
    partSectionHeading.font = .systemFont(ofSize: 12, weight: .semibold)
    partSectionHeading.textColor = .secondaryLabelColor
    doc.addSubview(partSectionHeading)

    partInspectorCard.onSafeCSSChanged = { [weak self] css in
      self?.pushSafeCSSDraft(css)
    }
    partInspectorCard.onStartPick = { [weak self] in
      self?.startPartPicking()
    }
    partInspectorCard.onCancelPick = { [weak self] in
      self?.cancelPartPicking()
    }
    partInspectorCard.onSelectPart = { [weak self] part in
      guard let self else { return }
      self.onHighlightPart?(self.themeID, part)
    }
    partInspectorCard.onHeightChanged = { [weak self] in
      self?.needsLayout = true
    }
    doc.addSubview(partInspectorCard)
  }

  private func layoutFormDocument(width: CGFloat) {
    let padX: CGFloat = width < 640 ? 16 : 22
    let cardW = max(320, width - padX * 2)
    let rowH: CGFloat = 38
    var y: CGFloat = 14

    sectionOffsets = []
    for idx in 0..<groupCards.count {
      let heading = sectionHeaders[idx].0
      heading.frame = NSRect(x: padX + 4, y: y, width: cardW - 8, height: 16)
      sectionOffsets.append(max(0, y - 10))
      y += 22

      let rows = cardRowCounts[idx]
      let cardH = CGFloat(rows) * rowH
      let card = groupCards[idx]
      card.frame = NSRect(x: padX, y: y, width: cardW, height: cardH)
      card.rowDividerYs = (1..<rows).map { CGFloat($0) * rowH }
      y += cardH + 18
    }

    // Layout shell row (card 1, row 0)
    let shellCardW = groupCards[1].bounds.width
    let pickerW = min(210, max(136, shellCardW * 0.38))
    shellLabel.frame = NSRect(x: 16, y: 10, width: max(100, shellCardW - pickerW - 44), height: 18)
    shellPicker.frame = NSRect(x: shellCardW - 16 - pickerW, y: 7, width: pickerW, height: 24)

    // Layout transparency mode toggles (card 3, row 0)
    let areaCardW = groupCards[3].bounds.width
    let halfW = floor((areaCardW - 40) / 2)
    transparencyToggle.frame = NSRect(x: 16, y: 8, width: halfW, height: 22)
    followThemeToggle.frame = NSRect(x: 24 + halfW, y: 8, width: max(120, areaCardW - 40 - halfW), height: 22)

    // Layout color rows
    for row in colorRows {
      let cw = groupCards[row.cardIndex].bounds.width
      let ry = CGFloat(row.rowIndex) * rowH
      let wellW: CGFloat = 44
      let hexW: CGFloat = 72
      row.well.frame = NSRect(x: cw - 16 - wellW, y: ry + 7, width: wellW, height: 24)
      row.hexLabel.frame = NSRect(x: row.well.frame.minX - 8 - hexW, y: ry + 11, width: hexW, height: 16)
      row.toggle.frame = NSRect(x: 16, y: ry + 8, width: max(120, row.hexLabel.frame.minX - 24), height: 22)
    }

    // Layout number rows
    for row in numberRows {
      let cw = groupCards[row.cardIndex].bounds.width
      let ry = CGFloat(row.rowIndex) * rowH
      let unitW: CGFloat = 20
      let inputW: CGFloat = 54
      let labelW = min(210, max(132, floor(cw * 0.34)))
      row.label.frame = NSRect(x: 16, y: ry + 10, width: labelW, height: 18)
      row.unitLabel.frame = NSRect(x: cw - 14 - unitW, y: ry + 11, width: unitW, height: 16)
      row.input.frame = NSRect(x: row.unitLabel.frame.minX - 4 - inputW, y: ry + 8, width: inputW, height: 22)
      let sliderX = row.label.frame.maxX + 12
      let sliderW = max(84, row.input.frame.minX - 10 - sliderX)
      row.slider.frame = NSRect(x: sliderX, y: ry + 7, width: sliderW, height: 24)
    }

    // Section 4: Per-Part Safe CSS Styles
    partSectionHeading.frame = NSRect(x: padX + 4, y: y, width: cardW - 8, height: 16)
    sectionOffsets.append(max(0, y - 10))
    y += 22
    let partH = partInspectorCard.preferredHeight(for: cardW)
    partInspectorCard.frame = NSRect(x: padX, y: y, width: cardW, height: partH)
    y += partH + 18

    doc.frame = NSRect(x: 0, y: 0, width: width, height: y + 10)
  }

  func load(theme: SavedThemeOption, data: ThemeAppearanceWorkspaceData, artwork: NSImage?,
            otherThemes: [SavedThemeOption], chinese: Bool, busy: Bool, preserveDraft: Bool = false) {
    let languageChanged = self.chinese != chinese
    let themesListChanged = self.otherThemes != otherThemes
    self.chinese = chinese
    self.busy = busy
    self.themeDisplayName = theme.name
    self.artworkImage = artwork
    self.otherThemes = otherThemes
    self.isLiveTarget = data.isLiveTarget
    self.offlineReason = data.offlineReason
    self.canOpenCodex = data.canOpenCodex
    self.canEditInCodex = data.canEditInCodex
    self.authoredTransparency = data.authoredTransparency
    self.presets = data.presets
    self.connectionState = data.resolvedConnectionState

    let switchedTheme = self.themeID != theme.id || !preserveDraft
    if switchedTheme || !isLiveTarget { previewGeneration += 1; connectingPreview = false; previewPending = false }
    self.themeID = theme.id
    if switchedTheme {
      self.initialData = data
      self.draft = data.current
      self.draftSafeCSS = data.safeCSS
      self.pickModeActive = false
      self.pendingStartPickOnLive = false
      self.selectedProfile = data.selectedProfile
      self.profiles = data.profiles
      self.persistentBannerMessage = nil
      showStatus(defaultFooterStatus())
    } else if !hasUnsavedChanges && persistentBannerMessage == nil {
      showStatus(defaultFooterStatus())
    }

    if switchedTheme || languageChanged {
      sectionTabs.setTitles([
        text("Wallpaper", "壁纸"),
        text("Colors", "配色"),
        text("Glass", "毛玻璃"),
        text("Opacity", "透明度"),
        text("Parts", "部件样式")
      ])
      partSectionHeading.stringValue = text("Part Styles & Safe CSS", "部件样式与 Safe CSS（指哪改哪）")

      schematicTitle.stringValue = text("Simulated Effect Schematic", "效果示意（本地模拟）")
      schematicHint.stringValue = text(
        "Click a region on the diagram to jump to its controls. This diagram reflects slider values locally and does not prove Codex is connected.",
        "点击左侧示意图任意区域可快速定位参数。此图仅为本地模拟效果，不代表真实 Codex 连接状态。"
      )

      profileLabel.stringValue = text("Profile:", "方案：")
      saveAsButton.title = text("Save As…", "另存为…")
      exportButton.title = text("Export ZIP…", "导出 ZIP…")
      revertButton.title = text("Revert", "还原")

      for (heading, en, zh) in sectionHeaders { heading.stringValue = text(en, zh) }
      shellLabel.stringValue = text("Appearance mode", "深浅外观")
      let selectedShell = max(0, shellPicker.indexOfSelectedItem)
      shellPicker.removeAllItems()
      shellPicker.addItems(withTitles: [
        text("Theme default", "跟随主题"), text("Follow app", "跟随应用"),
        text("Light", "浅色"), text("Dark", "深色")
      ])
      shellPicker.selectItem(at: min(selectedShell, shellPicker.numberOfItems - 1))

      for row in colorRows { row.toggle.title = text(row.en, row.zh) }
      for row in numberRows {
        row.label.stringValue = text(row.en, row.zh)
        row.slider.setAccessibilityLabel(row.label.stringValue)
        row.input.setAccessibilityLabel(row.label.stringValue)
      }
      transparencyToggle.title = text("Enable area transparency", "启用区域透明度")
      followThemeToggle.title = text("Follow theme defaults", "全部跟随主题")
    }

    saveAsButton.isEnabled = !busy
    exportButton.isEnabled = !busy
    profileMenuButton.isEnabled = !busy
    profilePicker.isEnabled = !busy
    regionMap.update(artwork: artwork, draft: draft, authoredTransparency: authoredTransparency, chinese: chinese)

    if switchedTheme || languageChanged {
      rebuildProfileMenu()
      rebuildProfileManagementMenu()
      syncControlsFromDraft()
    } else if themesListChanged {
      rebuildProfileManagementMenu()
    }
    partInspectorCard.load(
      safeCSS: draftSafeCSS,
      savedSafeCSS: initialData?.safeCSS ?? "",
      chinese: chinese,
      liveAvailable: isLiveTarget && connectionState == .verifiedLive,
      busy: busy,
      picking: pickModeActive,
      preserveSelection: !switchedTheme
    )
    refreshStatusBanner()
    updateDirtyState()
    needsLayout = true
  }

  func updateArtwork(_ image: NSImage?) {
    artworkImage = image
    regionMap.updateArtwork(image)
  }

  private func defaultFooterStatus() -> String {
    switch connectionState {
    case .verifiedLive:
      return text("Saved per theme · live preview enabled for this theme.", "仅作用于此主题 · 已开启实时预览。")
    case .connecting:
      return text("Connecting live preview for this theme…", "正在连接此主题的 Codex 实时预览…")
    case .disconnected:
      return offlineReason != nil
        ? text("Saved per theme · edits save locally until Codex is connected.",
               "仅作用于此主题 · 离线修改可先保存，连接 Codex 后可实时预览。")
        : text("Saved per theme · applies when you switch to this theme.", "仅作用于此主题 · 切换应用后自动生效。")
    case .previewFailed:
      return text("Live preview unavailable · draft kept. Retry to reconnect.", "实时预览暂不可用 · 草稿已保留，可重试连接。")
    }
  }

  private func refreshStatusBanner() {
    if let err = persistentBannerMessage {
      statusBanner.severity = err.severity
      statusBanner.label.stringValue = err.message
      statusBanner.label.textColor = err.severity == .error ? NativeStyle.redInk
        : (err.severity == .warning ? NativeStyle.orangeInk : .secondaryLabelColor)
      statusBanner.primaryAction.title = text("Retry Save", "重试保存")
      statusBanner.primaryAction.isHidden = !err.canRetrySave
      statusBanner.primaryAction.isEnabled = !busy
      statusBanner.secondaryAction.title = text("Reload Latest", "重新载入")
      statusBanner.secondaryAction.isHidden = !err.canReload
      statusBanner.secondaryAction.isEnabled = !busy
      statusBanner.isHidden = false
      statusBanner.needsLayout = true
      needsLayout = true
      return
    }

    switch connectionState {
    case .verifiedLive:
      statusBanner.isHidden = true
    case .disconnected:
      statusBanner.label.stringValue = offlineReason ?? ""
      statusBanner.label.textColor = .secondaryLabelColor
      statusBanner.severity = .warning
      statusBanner.primaryAction.title = text("Open Codex", "打开 Codex")
      statusBanner.primaryAction.isHidden = !canOpenCodex || onOpenCodex == nil
      statusBanner.primaryAction.isEnabled = !busy
      statusBanner.secondaryAction.isHidden = true
      statusBanner.isHidden = offlineReason == nil
    case .connecting:
      statusBanner.severity = .warning
      statusBanner.label.stringValue = text("Connecting to Codex for live preview… Sliders still update your draft.",
                                            "正在连接 Codex 实时预览… 拖动滑块仍会保留本地草稿。")
      statusBanner.label.textColor = NativeStyle.orangeInk
      statusBanner.primaryAction.isHidden = true
      statusBanner.secondaryAction.isHidden = true
      statusBanner.isHidden = false
    case .previewFailed(let detail):
      statusBanner.severity = .warning
      let base = text("Live preview failed", "实时预览失败")
      statusBanner.label.stringValue = detail.isEmpty
        ? text("Live preview failed. Your local draft is preserved and can still be saved.",
               "实时预览失败。本地草稿已保留，仍可继续修改或保存。")
        : "\(base): \(detail)"
      statusBanner.label.textColor = NativeStyle.orangeInk
      statusBanner.primaryAction.title = text("Retry Preview", "重试预览")
      statusBanner.primaryAction.isHidden = false
      statusBanner.primaryAction.isEnabled = !busy
      statusBanner.secondaryAction.isHidden = true
      statusBanner.isHidden = false
    }
    statusBanner.needsLayout = true
    needsLayout = true
  }

  private func updateSchematicSummary() {
    let tint = draft.overlayOpacity.map { "\(Int($0.rounded()))%" } ?? text("Theme", "默认")
    let colorOverrides = [draft.textColor, draft.mutedColor, draft.accentColor, draft.caretColor].compactMap { $0 }.count
    let colorText = colorOverrides > 0 ? text("\(colorOverrides) custom", "\(colorOverrides) 项自定义") : text("Theme", "默认")
    let blur = max(draft.composerBlur ?? 0, draft.menuBlur ?? 0)
    let glassText = blur > 0 ? "\(Int(blur.rounded()))px" : text("Default", "默认")
    let opacityText = draft.transparencyEnabled
      ? "\(Int((draft.globalTransparency ?? authoredTransparency).rounded()))%"
      : text("Off", "关闭")
    schematicSummary.stringValue = text(
      "Tint: \(tint)  ·  Colors: \(colorText)  ·  Blur: \(glassText)  ·  Opacity: \(opacityText)",
      "遮罩：\(tint)  ·  配色：\(colorText)  ·  模糊：\(glassText)  ·  透明度：\(opacityText)"
    )
  }

  private func rebuildProfileMenu() {
    let menu = NSMenu()
    menu.autoenablesItems = false
    func add(_ title: String, _ choice: Choice? = nil) {
      let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
      item.isEnabled = choice != nil
      item.representedObject = choice.map { $0 as Any }
      if choice != nil { item.indentationLevel = 1 }
      menu.addItem(item)
    }
    add(text("Profiles for “\(themeDisplayName)”", "「\(themeDisplayName)」的自定义方案"))
    add(text("Custom (unnamed)", "自定义（未命名）"), .custom)
    for name in profiles.keys.sorted(by: { $0.localizedStandardCompare($1) == .orderedAscending }) {
      add(name, .profile(name))
    }
    let orderedPresets = ["author", "readability-first", "heavy-frost", "night-glaze", "true-color", "hacker-green", "purple-mood"]
    let available = orderedPresets.filter { presets[$0] != nil || draft.presetKey == $0 }
    if !available.isEmpty {
      menu.addItem(.separator())
      add(text("Built-in presets (applied to this theme)", "内置预设模板（仅作用于此主题）"))
      for key in available { add(presetTitle(key), .preset(key)) }
    }
    profilePicker.menu = menu
    selectCurrentProfileInPicker()
  }

  private func selectCurrentProfileInPicker() {
    let choice: Choice = draft.presetKey.map(Choice.preset) ?? selectedProfile.map(Choice.profile) ?? .custom
    let index = profilePicker.itemArray.firstIndex { ($0.representedObject as? Choice) == choice }
    profilePicker.selectItem(at: index ?? 1)
  }

  private func rebuildProfileManagementMenu() {
    let menu = NSMenu()
    menu.autoenablesItems = false
    menu.addItem(NSMenuItem(title: "", action: nil, keyEquivalent: ""))

    let renameItem = NSMenuItem(title: text("Rename Current Profile…", "重命名当前方案…"),
                                action: #selector(renameCurrentProfile), keyEquivalent: "")
    renameItem.target = self
    renameItem.isEnabled = !busy && selectedProfile != nil
    menu.addItem(renameItem)

    let deleteItem = NSMenuItem(title: text("Delete Current Profile…", "删除当前方案…"),
                                action: #selector(deleteCurrentProfile), keyEquivalent: "")
    deleteItem.target = self
    deleteItem.isEnabled = !busy && selectedProfile != nil
    menu.addItem(deleteItem)

    if !otherThemes.isEmpty {
      menu.addItem(.separator())
      let copyRoot = NSMenuItem(title: text("Copy Settings to Theme", "复制外观参数到其他主题"), action: nil, keyEquivalent: "")
      let submenu = NSMenu()
      submenu.autoenablesItems = false
      for target in otherThemes {
        let item = NSMenuItem(title: target.name, action: #selector(copyToThemeMenuAction(_:)), keyEquivalent: "")
        item.target = self
        item.representedObject = target.id
        item.isEnabled = !busy
        submenu.addItem(item)
      }
      copyRoot.submenu = submenu
      menu.addItem(copyRoot)
    }

    menu.addItem(.separator())
    let resetItem = NSMenuItem(title: text("Reset Look (Keep Transparency)", "恢复原版外观（保留透明度）"),
                               action: #selector(resetLookKeepingTransparency), keyEquivalent: "")
    resetItem.target = self
    resetItem.isEnabled = !busy
    menu.addItem(resetItem)

    profileMenuButton.menu = menu
  }

  private func syncControlsFromDraft() {
    suppressEditing = true
    defer { suppressEditing = false }
    selectCurrentProfileInPicker()
    let shellOrder = ["auto", "light", "dark"]
    if let s = draft.shell, let idx = shellOrder.firstIndex(of: s) {
      shellPicker.selectItem(at: idx + 1)
    } else {
      shellPicker.selectItem(at: 0)
    }
    for row in colorRows {
      let val = draft[keyPath: row.key]
      row.toggle.state = val == nil ? .off : .on
      row.well.color = Self.parseHex(val ?? row.defaultHex)
      row.well.isEnabled = val != nil
      row.hexLabel.stringValue = val ?? text("Theme", "跟随主题")
      row.hexLabel.textColor = val != nil ? .secondaryLabelColor : .tertiaryLabelColor
    }
    for row in numberRows {
      let val = row.read(draft)
      if row.input.currentEditor() == nil {
        row.input.stringValue = val.map(Self.formatNumber) ?? ""
      }
      let fallback = row.isArea ? (draft.globalTransparency ?? authoredTransparency) : row.defaultValue
      row.slider.doubleValue = val ?? fallback
      row.input.placeholderString = row.isArea ? Self.formatNumber(fallback) : text("Theme", "主题")
    }
    transparencyToggle.state = draft.transparencyEnabled ? .on : .off
    followThemeToggle.state = draft.followTheme ? .on : .off
    regionMap.update(artwork: artworkImage, draft: draft, authoredTransparency: authoredTransparency, chinese: chinese)
    updateSchematicSummary()
  }

  private func readControls(includeAppearance: Bool = true) -> ThemeAppearanceValues? {
    var next = draft
    next.transparencyEnabled = transparencyToggle.state == .on
    next.followTheme = followThemeToggle.state == .on
    if includeAppearance {
      let shellOrder = ["auto", "light", "dark"]
      next.shell = shellPicker.indexOfSelectedItem > 0 ? shellOrder[shellPicker.indexOfSelectedItem - 1] : nil
      for row in colorRows {
        if row.toggle.state == .on, let rgb = row.well.color.usingColorSpace(.sRGB) {
          let r = Int((min(1, max(0, rgb.redComponent)) * 255).rounded())
          let g = Int((min(1, max(0, rgb.greenComponent)) * 255).rounded())
          let b = Int((min(1, max(0, rgb.blueComponent)) * 255).rounded())
          next[keyPath: row.key] = String(format: "#%02X%02X%02X", r, g, b)
        } else {
          next[keyPath: row.key] = nil
        }
      }
    } else {
      next.shell = nil
      next.presetKey = nil
      for row in colorRows { next[keyPath: row.key] = nil }
      next.imageFocusX = nil
      next.imageFocusY = nil
      next.imageZoom = nil
      next.overlayOpacity = nil
      next.composerBlur = nil
      next.menuBlur = nil
      next.borderOpacity = nil
    }
    for row in numberRows where includeAppearance || row.keepsTransparency {
      let raw = row.input.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
      if raw.isEmpty {
        row.write(&next, nil)
      } else if let val = Double(raw), (row.slider.minValue...row.slider.maxValue).contains(val) {
        row.write(&next, val)
      } else {
        showStatus(text("Enter a valid number (\(Int(row.slider.minValue))–\(Int(row.slider.maxValue))).",
                        "请输入有效数值（\(Int(row.slider.minValue))–\(Int(row.slider.maxValue))）。"), error: true)
        return nil
      }
    }
    return next
  }

  private func pushDraft(_ next: ThemeAppearanceValues) {
    if next != draft {
      var updated = next
      if updated.presetKey != nil && presets[updated.presetKey!] != updated {
        updated.presetKey = nil
      }
      draft = updated
    }
    persistentBannerMessage = nil
    if isLiveTarget {
      previewGeneration += 1
      let generation = previewGeneration
      previewPending = true
      let editingID = themeID
      let complete: (Result<Void, Error>) -> Void = { [weak self] result in
        guard let self, self.themeID == editingID, self.previewGeneration == generation, self.isLiveTarget else { return }
        self.connectingPreview = false
        self.previewPending = false
        switch result {
        case .success:
          self.connectionState = self.canEditInCodex ? .verifiedLive : .disconnected
          self.showStatus(self.text("Live preview updated. Click Save to keep changes.", "已实时预览，点击「保存」固化到此主题。"))
        case .failure(let error):
          self.connectionState = .previewFailed(error.localizedDescription)
          self.showStatus(self.text("Preview failed · draft preserved locally.", "实时预览失败 · 本地草稿已保留。"), error: true)
        }
        self.onConnectionStateChanged?(self.connectionState)
        self.partInspectorCard.load(
          safeCSS: self.draftSafeCSS,
          savedSafeCSS: self.initialData?.safeCSS ?? "",
          chinese: self.chinese,
          liveAvailable: self.isLiveTarget && self.connectionState == .verifiedLive,
          busy: self.busy,
          picking: self.pickModeActive,
          preserveSelection: true
        )
        self.refreshStatusBanner()
        self.updateDirtyState()
        if self.pendingStartPickOnLive && self.isLiveTarget && self.connectionState == .verifiedLive {
          self.pendingStartPickOnLive = false
          self.startPartPicking()
        }
      }
      if let onPreviewAsync { onPreviewAsync(themeID, draft, complete) }
      else {
        do { try onPreview?(themeID, draft); complete(.success(())) }
        catch { complete(.failure(error)) }
      }
    } else {
      connectingPreview = false
      showStatus(text("Unsaved draft · click Save to store for this theme.", "草稿已修改 · 点击「保存」存入此主题。"))
    }
    syncControlsFromDraft()
    rebuildProfileManagementMenu()
    refreshStatusBanner()
    updateDirtyState()
  }

  var hasUnsavedChanges: Bool {
    guard let initialData else { return false }
    return draft != initialData.current
      || draftSafeCSS != initialData.safeCSS
      || selectedProfile != initialData.selectedProfile
      || profiles != initialData.profiles
  }

  func handlePickedPart(_ rawPart: String?) {
    pickModeActive = false
    partInspectorCard.setPickingState(false)
    guard let rawPart, let part = SafeCSSPart(rawValue: rawPart) else {
      showStatus(text("Part picking cancelled.", "已取消部件点选。"))
      return
    }
    partInspectorCard.selectPart(part)
    scrollToSection(4)
    partInspectorCard.setValidationFeedback(
      text("Picked “\(part.title(chinese: false))” (\(part.rawValue))",
           "已定位到「\(part.title(chinese: true))」（\(part.rawValue)）"),
      isError: false
    )
    showStatus(text("Selected part: \(part.title(chinese: false)).", "已选中部件：\(part.title(chinese: true))。"))
  }

  func triggerPartPicking() {
    scrollToSection(4)
    guard isLiveTarget, !busy else { return }
    if connectionState == .verifiedLive {
      pendingStartPickOnLive = false
      startPartPicking()
    } else {
      pendingStartPickOnLive = true
      connectLivePreviewIfNeeded()
    }
  }

  private func startPartPicking() {
    guard isLiveTarget, !busy else { return }
    pendingStartPickOnLive = false
    pickModeActive = true
    partInspectorCard.setPickingState(true)
    showStatus(text("Hover Codex to pick any part · Tab for parent · ⌥+Click to open menus · Esc to cancel.",
                    "请在 Codex 中点击部件 · Tab 选上层 · ⌥+点击可展开菜单 · Esc 取消。"))
    let editingID = themeID
    onSetPickModeAsync?(editingID, true) { [weak self] result in
      guard let self, self.themeID == editingID else { return }
      if case .failure(let error) = result {
        self.pickModeActive = false
        self.partInspectorCard.setPickingState(false)
        self.partInspectorCard.setValidationFeedback(
          self.text("Could not start part picker: \(error.localizedDescription)",
                    "无法启动点选模式：\(error.localizedDescription)"),
          isError: true
        )
      }
    }
  }

  private func cancelPartPicking() {
    pickModeActive = false
    partInspectorCard.setPickingState(false)
    onSetPickModeAsync?(themeID, false) { _ in }
  }

  private func pushSafeCSSDraft(_ css: String) {
    draftSafeCSS = css
    persistentBannerMessage = nil
    updateDirtyState()
    guard isLiveTarget, let onPreviewSafeCSSAsync else {
      partInspectorCard.setValidationFeedback(
        text("Draft updated locally · click Save to write theme.css.", "本地部件样式已修改 · 点击「保存」写入 theme.css。"),
        isError: false
      )
      showStatus(text("Unsaved part styles · click Save to store for this theme.", "部件样式已修改 · 点击「保存」存入此主题。"))
      return
    }
    previewGeneration += 1
    let generation = previewGeneration
    previewPending = true
    updateDirtyState()
    let editingID = themeID
    onPreviewSafeCSSAsync(editingID, css) { [weak self] result in
      guard let self, self.themeID == editingID, self.previewGeneration == generation, self.isLiveTarget else { return }
      self.previewPending = false
      switch result {
      case .success:
        let pending = self.partInspectorCard.modifiedPartsList()
        if pending.isEmpty {
          self.partInspectorCard.setValidationFeedback(
            self.text("Safe CSS live preview active.", "Safe CSS 校验通过，已实时预览。"),
            isError: false
          )
          self.showStatus(self.text("Part style preview updated. Click Save to keep changes.", "部件样式已实时预览，点击「保存」固化。"))
        } else {
          let names = pending.prefix(3).map { $0.shortTitle(chinese: self.chinese) }.joined(separator: self.chinese ? "、" : ", ")
          let suffix = pending.count > 3 ? (self.chinese ? " 等 \(pending.count) 项" : " +\(pending.count - 3)") : ""
          self.partInspectorCard.setValidationFeedback(
            self.text("Previewing unsaved edits: \(names)\(suffix)", "已实时预览待保存部件：\(names)\(suffix)"),
            isError: false
          )
          self.showStatus(self.text("Unsaved parts: \(names)\(suffix) · click Save to keep.",
                                    "待保存部件：\(names)\(suffix) · 点击「保存」生效。"))
        }
      case .failure(let error):
        if error is ThemeSafeCSSError {
          self.partInspectorCard.setValidationFeedback(error.localizedDescription, isError: true)
          self.showStatus(self.text("Safe CSS rejected · fix syntax or disallowed properties.", "Safe CSS 未通过校验，请检查属性或语法。"), error: true)
        } else {
          self.connectionState = .previewFailed(error.localizedDescription)
          self.onConnectionStateChanged?(self.connectionState)
          self.refreshStatusBanner()
        }
      }
      self.updateDirtyState()
    }
  }

  var activeThemeDisplayName: String { themeDisplayName }
  private var connectingPreview = false
  func connectLivePreviewIfNeeded() {
    guard !connectingPreview, !busy, isLiveTarget, case .connecting = connectionState else { return }
    connectingPreview = true
    pushDraft(draft)
  }

  var currentConnectionState: ThemeAppearanceConnectionState { connectionState }
  var currentDraft: ThemeAppearanceValues { draft }

  var canStartInlinePartPicking: Bool { isLiveTarget && !busy }

  func updateDirtyState() {
    let dirty = hasUnsavedChanges
    revertButton.isEnabled = !busy && dirty
    let modifiedParts = partInspectorCard.modifiedPartsList().count
    if dirty {
      saveButton.title = modifiedParts > 0
        ? text("Save (\(modifiedParts))", "保存 (\(modifiedParts))")
        : text("Save •", "保存 •")
    } else {
      saveButton.title = text("Save", "保存")
    }
    saveButton.isEnabled = !busy && !previewPending
    onDirtyChanged?(dirty)
    needsLayout = true
  }

  @discardableResult
  func revertLivePreviewAndDiscard() -> Bool {
    guard let initialData else { return true }
    draft = initialData.current
    draftSafeCSS = initialData.safeCSS
    pickModeActive = false
    selectedProfile = initialData.selectedProfile
    profiles = initialData.profiles
    var rollbackSucceeded = true
    if isLiveTarget {
      do {
        try onPreview?(themeID, draft)
      } catch {
        rollbackSucceeded = false
        persistentBannerMessage = (
          .warning,
          text("Local draft was discarded, but live preview could not be reverted: \(error.localizedDescription)",
               "本地草稿已放弃，但未能恢复 Codex 实时预览：\(error.localizedDescription)"),
          false,
          false
        )
      }
      onPreviewSafeCSSAsync?(themeID, draftSafeCSS) { _ in }
    }
    if rollbackSucceeded {
      persistentBannerMessage = nil
    }
    partInspectorCard.load(
      safeCSS: draftSafeCSS,
      savedSafeCSS: initialData.safeCSS,
      chinese: chinese,
      liveAvailable: isLiveTarget && connectionState == .verifiedLive,
      busy: busy,
      picking: false,
      preserveSelection: true
    )
    rebuildProfileMenu()
    rebuildProfileManagementMenu()
    syncControlsFromDraft()
    refreshStatusBanner()
    updateDirtyState()
    return rollbackSucceeded
  }

  func commitSaveIfValid() -> Bool {
    window?.makeFirstResponder(nil)
    guard let current = readControls() else { return false }
    draft = current
    if let name = selectedProfile {
      var profileValue = current
      profileValue.presetKey = nil
      profiles[name] = profileValue
    }
    return commitSave(successMessage: text("Saved appearance for “\(themeDisplayName)”.",
                                           "已保存「\(themeDisplayName)」的外观设置。"))
  }

  override func layout() {
    super.layout()
    let width = bounds.width
    let height = bounds.height
    let pad: CGFloat = width < 680 ? 16 : 22
    let twoRowRibbon = width < 700
    let ribbonHeight: CGFloat = twoRowRibbon ? 74 : 44
    let footerHeight: CGFloat = 48

    ribbon.frame = NSRect(x: 0, y: 0, width: width, height: ribbonHeight)
    let tabW = min(twoRowRibbon ? width - pad * 2 : 344, max(240, sectionTabs.preferredWidth))
    let saveAsW = max(70, ceil(saveAsButton.intrinsicContentSize.width))
    let labelW = ceil(profileLabel.intrinsicContentSize.width) + 2

    if twoRowRibbon {
      sectionTabs.frame = NSRect(x: pad, y: 8, width: min(width - pad * 2, max(240, tabW)), height: 26)
      let row2Y: CGFloat = 41
      profileLabel.frame = NSRect(x: pad, y: row2Y + 4, width: labelW, height: 17)
      let pickerX = profileLabel.frame.maxX + 6
      let pickerW = min(220, max(120, width - pad - 28 - 6 - saveAsW - 6 - pickerX))
      profilePicker.frame = NSRect(x: pickerX, y: row2Y, width: pickerW, height: 24)
      saveAsButton.frame = NSRect(x: profilePicker.frame.maxX + 6, y: row2Y - 1, width: saveAsW, height: 26)
      profileMenuButton.frame = NSRect(x: saveAsButton.frame.maxX + 6, y: row2Y - 1, width: 28, height: 26)
    } else {
      sectionTabs.frame = NSRect(x: pad, y: 9, width: tabW, height: 26)
      var cursor = width - pad
      profileMenuButton.frame = NSRect(x: cursor - 28, y: 9, width: 28, height: 26)
      cursor = profileMenuButton.frame.minX - 6
      saveAsButton.frame = NSRect(x: cursor - saveAsW, y: 9, width: saveAsW, height: 26)
      cursor = saveAsButton.frame.minX - 6
      let maxPickerW = max(124, cursor - sectionTabs.frame.maxX - labelW - 22)
      let pickerW = min(192, maxPickerW)
      profilePicker.frame = NSRect(x: cursor - pickerW, y: 10, width: pickerW, height: 24)
      cursor = profilePicker.frame.minX - 6
      profileLabel.frame = NSRect(x: cursor - labelW, y: 13, width: labelW, height: 17)
    }

    var bodyY = ribbonHeight
    if !statusBanner.isHidden {
      let bannerH: CGFloat = 42
      statusBanner.frame = NSRect(x: 0, y: bodyY, width: width, height: bannerH)
      statusBanner.needsLayout = true
      bodyY += bannerH
    }

    let bodyH = max(80, height - bodyY - footerHeight)
    scrollBackdrop.frame = NSRect(x: 0, y: bodyY, width: width, height: bodyH)
    scroll.frame = scrollBackdrop.bounds
    layoutFormDocument(width: max(320, scroll.contentSize.width))

    footer.frame = NSRect(x: 0, y: height - footerHeight, width: width, height: footerHeight)
    let exportW = max(96, ceil(exportButton.intrinsicContentSize.width))
    exportButton.frame = NSRect(x: pad, y: 10, width: exportW, height: 28)
    let saveW = max(84, ceil(saveButton.intrinsicContentSize.width))
    let revW = max(72, ceil(revertButton.intrinsicContentSize.width))
    saveButton.frame = NSRect(x: width - pad - saveW, y: 10, width: saveW, height: 28)
    revertButton.frame = NSRect(x: saveButton.frame.minX - 8 - revW, y: 10, width: revW, height: 28)
    let statusX = exportButton.frame.maxX + 12
    statusLabel.frame = NSRect(x: statusX, y: 16, width: max(60, revertButton.frame.minX - statusX - 10), height: 17)
  }

  private func jumpToZone(_ zone: CodexRegionMapView.Zone) {
    switch zone {
    case .wallpaper: scrollToSection(0)
    case .sidebar, .messages: scrollToSection(3)
    case .composer, .menu: scrollToSection(2)
    }
  }

  private func scrollToSection(_ index: Int) {
    guard sectionOffsets.indices.contains(index) else { return }
    sectionTabs.setActive(index)
    let maxY = max(0, doc.frame.height - scroll.contentSize.height)
    let targetY = min(maxY, sectionOffsets[index])
    NSAnimationContext.runAnimationGroup { ctx in
      ctx.duration = 0.20
      scroll.contentView.animator().setBoundsOrigin(NSPoint(x: 0, y: targetY))
    }
    for (idx, item) in sectionHeaders.enumerated() {
      item.0.textColor = idx == index ? .controlAccentColor : .secondaryLabelColor
    }
    partSectionHeading.textColor = index == 4 ? .controlAccentColor : .secondaryLabelColor
    for (idx, card) in groupCards.enumerated() {
      card.highlighted = idx == index
    }
    let zoneMap: [CodexRegionMapView.Zone?] = [.wallpaper, .messages, .composer, .sidebar]
    regionMap.highlightZone(zoneMap.indices.contains(index) ? zoneMap[index] : nil)
  }

  private func presentAlert(_ alert: NSAlert, completion: @escaping (NSApplication.ModalResponse) -> Void) {
    if let presenter = confirmSheetPresenter {
      presenter(alert, completion)
    } else if let window {
      alert.beginSheetModal(for: window, completionHandler: completion)
    } else {
      completion(alert.runModal())
    }
  }

  @objc private func triggerExport() { onExportZIP?(themeID) }
  @objc private func retrySaveFromBanner() {
    if persistentBannerMessage == nil, case .disconnected = connectionState, canOpenCodex {
      onOpenCodex?()
    } else if persistentBannerMessage == nil, case .previewFailed = connectionState {
      pushDraft(draft)
    } else {
      _ = commitSaveIfValid()
    }
  }
  @objc private func reloadLatestFromBanner() {
    let performReload = { [weak self] in
      guard let self else { return }
      self.persistentBannerMessage = nil
      self.onReloadLatest?(self.themeID)
    }
    if hasUnsavedChanges {
      let alert = NSAlert()
      alert.alertStyle = .warning
      alert.messageText = text("Discard unsaved changes and reload latest settings?",
                               "放弃未保存修改并重新载入最新设置？")
      alert.informativeText = text("Reloading replaces your current edits for “\(themeDisplayName)” with the latest saved settings.",
                                   "重新载入将丢弃「\(themeDisplayName)」当前未保存的修改，并恢复为已保存的最新设置。")
      alert.addButton(withTitle: text("Cancel", "取消"))
      alert.addButton(withTitle: text("Discard & Reload", "放弃并重新载入"))
      alert.buttons[1].hasDestructiveAction = true
      presentAlert(alert) { response in
        if response == .alertSecondButtonReturn { performReload() }
      }
      return
    }
    performReload()
  }

  func syncLivePreviewAfterReload() {
    guard isLiveTarget else { return }
    do {
      try onPreview?(themeID, draft)
    } catch {
      persistentBannerMessage = (
        .warning,
        text("Reloaded saved settings, but live preview could not be synced: \(error.localizedDescription)",
             "已重新载入最新保存设置，但未能同步更新 Codex 实时预览：\(error.localizedDescription)"),
        false,
        false
      )
      refreshStatusBanner()
      showStatus(text("Reloaded · live preview sync failed.", "已重新载入 · 实时预览同步失败。"), error: true)
    }
  }

  private func applyProfileChoice(_ choice: Choice) {
    switch choice {
    case .preset(let key):
      guard var template = presets[key] else { selectCurrentProfileInPicker(); return }
      template.presetKey = key
      selectedProfile = nil
      draft = template
      pushDraft(template)
    case .profile(let name):
      guard let saved = profiles[name] else { selectCurrentProfileInPicker(); return }
      selectedProfile = name
      draft = saved
      pushDraft(saved)
    case .custom:
      selectedProfile = nil
      draft.presetKey = nil
      rebuildProfileManagementMenu()
      selectCurrentProfileInPicker()
    }
  }

  @objc private func selectProfileItem(_ sender: NSPopUpButton) {
    guard let choice = sender.selectedItem?.representedObject as? Choice else {
      selectCurrentProfileInPicker(); return
    }
    let currentChoice: Choice = draft.presetKey.map(Choice.preset) ?? selectedProfile.map(Choice.profile) ?? .custom
    if choice == currentChoice { return }

    // Never silently overwrite unsaved edits when switching to another profile or built-in preset
    if hasUnsavedChanges && choice != .custom {
      selectCurrentProfileInPicker()
      let targetLabel: String
      switch choice {
      case .preset(let key): targetLabel = presetTitle(key)
      case .profile(let name): targetLabel = name
      case .custom: targetLabel = text("Custom", "自定义")
      }
      let alert = NSAlert()
      alert.alertStyle = .warning
      alert.messageText = text("Switch to “\(targetLabel)”?", "切换到「\(targetLabel)」？")
      alert.informativeText = text("Switching profiles or presets replaces your unsaved changes for “\(themeDisplayName)”.",
                                   "切换方案或内置预设会替换「\(themeDisplayName)」当前未保存的修改。")
      alert.addButton(withTitle: text("Save First", "先保存再切换"))
      alert.addButton(withTitle: text("Discard & Switch", "放弃并切换"))
      alert.addButton(withTitle: text("Cancel", "取消"))
      alert.buttons[1].hasDestructiveAction = true
      presentAlert(alert) { [weak self] response in
        guard let self else { return }
        if response == .alertFirstButtonReturn {
          if self.commitSaveIfValid() { self.applyProfileChoice(choice) }
        } else if response == .alertSecondButtonReturn {
          self.applyProfileChoice(choice)
        }
      }
      return
    }
    applyProfileChoice(choice)
  }

  @objc private func saveAsNewProfile() {
    window?.makeFirstResponder(nil)
    guard let current = readControls() else { return }
    guard profiles.count < 32 else {
      showStatus(text("This theme reached the 32-profile limit.", "此主题自定义方案已达 32 套上限。"), error: true)
      return
    }
    promptProfileNameSheet(
      title: text("Save as Profile for This Theme", "另存为此主题的自定义方案"),
      message: text("This profile belongs only to “\(themeDisplayName)”.", "该方案仅保存在「\(themeDisplayName)」下。"),
      initial: suggestedProfileName(base: text("My Look", "我的方案"))
    ) { [weak self] name in
      guard let self else { return }
      var stored = current
      stored.presetKey = nil
      self.profiles[name] = stored
      self.selectedProfile = name
      self.draft = stored
      _ = self.commitSave(successMessage: self.text("Saved profile “\(name)”.", "已保存方案「\(name)」。"))
    }
  }

  @objc private func renameCurrentProfile() {
    guard let oldName = selectedProfile, let entry = profiles[oldName] else { return }
    promptProfileNameSheet(
      title: text("Rename Profile", "重命名方案"),
      message: text("Enter a new name for “\(oldName)”.", "为「\(oldName)」输入新名称。"),
      initial: oldName,
      excluding: oldName
    ) { [weak self] newName in
      guard let self else { return }
      self.profiles.removeValue(forKey: oldName)
      self.profiles[newName] = entry
      self.selectedProfile = newName
      _ = self.commitSave(successMessage: self.text("Renamed profile to “\(newName)”.", "方案已重命名为「\(newName)」。"))
    }
  }

  @objc private func deleteCurrentProfile() {
    guard let name = selectedProfile else { return }
    let alert = NSAlert()
    alert.alertStyle = .warning
    alert.messageText = text("Delete profile “\(name)”?", "删除方案「\(name)」？")
    alert.informativeText = text("Your current appearance sliders stay intact as an unnamed custom look.",
                                 "删除后当前界面参数仍会保留为未命名自定义设置。")
    alert.addButton(withTitle: text("Cancel", "取消"))
    alert.addButton(withTitle: text("Delete", "删除"))
    alert.buttons[1].hasDestructiveAction = true
    presentAlert(alert) { [weak self] response in
      guard let self, response == .alertSecondButtonReturn else { return }
      self.profiles.removeValue(forKey: name)
      self.selectedProfile = nil
      _ = self.commitSave(successMessage: self.text("Deleted profile “\(name)”.", "已删除方案「\(name)」。"))
    }
  }

  @objc private func copyToThemeMenuAction(_ sender: NSMenuItem) {
    guard let targetID = sender.representedObject as? String,
          let current = readControls() else { return }
    let targetName = otherThemes.first(where: { $0.id == targetID })?.name ?? targetID
    let alert = NSAlert()
    alert.alertStyle = .warning
    alert.messageText = text("Replace appearance settings for “\(targetName)”?", "覆盖「\(targetName)」的外观设置？")
    alert.informativeText = hasUnsavedChanges
      ? text("This copies your current edited parameters from “\(themeDisplayName)” and overwrites “\(targetName)”’s saved appearance. Target named profiles stay intact.",
             "将把「\(themeDisplayName)」当前调整中的参数复制到「\(targetName)」，并覆盖其已保存的外观设置（不会删除目标的自定义方案列表）。")
      : text("This overwrites “\(targetName)”’s saved appearance with “\(themeDisplayName)”’s settings. Target named profiles stay intact.",
             "将使用「\(themeDisplayName)」的外观参数覆盖「\(targetName)」已保存的外观设置（不会删除目标的自定义方案列表）。")
    alert.addButton(withTitle: text("Cancel", "取消"))
    alert.addButton(withTitle: text("Replace Appearance", "覆盖目标外观"))
    alert.buttons[1].hasDestructiveAction = true
    presentAlert(alert) { [weak self] response in
      guard let self, response == .alertSecondButtonReturn else { return }
      do {
        try self.onCopyToTheme?(self.themeID, current, targetID)
        self.showStatus(self.text("Copied appearance settings to “\(targetName)”.", "已将外观参数复制到「\(targetName)」。"))
      } catch {
        self.showStatus(self.text("Could not copy settings to target theme.", "无法复制外观参数到目标主题。"), error: true)
      }
    }
  }

  @objc private func resetLookKeepingTransparency() {
    let performReset = { [weak self] in
      guard let self, let reset = self.readControls(includeAppearance: false) else { return }
      self.selectedProfile = nil
      self.draft = reset
      self.pushDraft(reset)
    }
    if hasUnsavedChanges {
      let alert = NSAlert()
      alert.alertStyle = .warning
      alert.messageText = text("Reset look to theme defaults?", "恢复「\(themeDisplayName)」原版外观？")
      alert.informativeText = text("Your unsaved color, tint, and glass changes will be replaced. Area transparency values are kept.",
                                   "当前未保存的颜色、遮罩与毛玻璃修改将被重置，区域透明度会保留。")
      alert.addButton(withTitle: text("Cancel", "取消"))
      alert.addButton(withTitle: text("Reset Look", "恢复原版外观"))
      alert.buttons[1].hasDestructiveAction = true
      presentAlert(alert) { response in
        if response == .alertSecondButtonReturn { performReset() }
      }
      return
    }
    performReset()
  }

  @objc private func revertChanges() {
    if isLiveTarget, onPreviewAsync != nil, let initialData {
      draft = initialData.current
      let cssChanged = draftSafeCSS != initialData.safeCSS
      draftSafeCSS = initialData.safeCSS
      pickModeActive = false
      selectedProfile = initialData.selectedProfile
      profiles = initialData.profiles
      persistentBannerMessage = nil
      partInspectorCard.load(
        safeCSS: draftSafeCSS,
        chinese: chinese,
        liveAvailable: isLiveTarget && connectionState == .verifiedLive,
        busy: busy,
        picking: false,
        preserveSelection: true
      )
      rebuildProfileMenu()
      rebuildProfileManagementMenu()
      pushDraft(draft)
      if cssChanged {
        onPreviewSafeCSSAsync?(themeID, draftSafeCSS) { _ in }
      }
      showStatus(text("Reverted unsaved changes.", "已还原未保存的修改。"))
      return
    }
    let ok = revertLivePreviewAndDiscard()
    if ok {
      showStatus(text("Reverted unsaved changes.", "已还原未保存的修改。"))
    } else {
      showStatus(text("Local draft reverted, but live preview rollback failed.", "本地草稿已还原，但实时预览回滚失败。"), error: true)
    }
  }

  @objc private func saveChanges() {
    _ = commitSaveIfValid()
  }

  @discardableResult
  private func commitSave(successMessage: String) -> Bool {
    guard !previewPending else { return false }
    do {
      let cssToSave: String? = (initialData != nil && draftSafeCSS != initialData?.safeCSS) ? draftSafeCSS : nil
      try onSave?(themeID, draft, selectedProfile, profiles, cssToSave)
      if var initCopy = initialData {
        initCopy.current = draft
        initCopy.safeCSS = draftSafeCSS
        initCopy.selectedProfile = selectedProfile
        initCopy.profiles = profiles
        initialData = initCopy
      }
      persistentBannerMessage = nil
      partInspectorCard.load(
        safeCSS: draftSafeCSS,
        savedSafeCSS: draftSafeCSS,
        chinese: chinese,
        liveAvailable: isLiveTarget && connectionState == .verifiedLive,
        busy: busy,
        picking: pickModeActive,
        preserveSelection: true
      )
      partInspectorCard.setValidationFeedback(nil, isError: false)
      rebuildProfileMenu()
      rebuildProfileManagementMenu()
      syncControlsFromDraft()
      refreshStatusBanner()
      updateDirtyState()
      showStatus(successMessage)
      return true
    } catch let saveError as ThemeAppearanceSaveError {
      switch saveError {
      case .conflict(let detail):
        let msg = detail.isEmpty
          ? text("Settings changed elsewhere. Your draft is preserved — reload latest or retry.",
                 "外部已修改此主题设置。当前草稿已保留，请重新载入或重试保存。")
          : detail
        persistentBannerMessage = (.error, msg, true, true)
      case .failed(let detail):
        let msg = detail.isEmpty
          ? text("Could not save appearance settings. Your unsaved draft is preserved.",
                 "保存外观设置失败，当前草稿已完整保留，可稍后重试。")
          : detail
        persistentBannerMessage = (.error, msg, true, false)
      }
      refreshStatusBanner()
      showStatus(text("Save failed · draft kept.", "保存失败 · 草稿已保留。"), error: true)
      return false
    } catch {
      let reflected = String(reflecting: error)
      let isConflict = reflected.contains("preferencesChanged")
        || error.localizedDescription.localizedCaseInsensitiveContains("changed elsewhere")
      if isConflict {
        persistentBannerMessage = (
          .error,
          text("Settings changed elsewhere. Your draft is preserved — reload latest or retry.",
               "外部已修改此主题设置。当前草稿已保留，请重新载入或重试保存。"),
          true,
          true
        )
        refreshStatusBanner()
        showStatus(text("Conflict detected · draft kept.", "检测到外部修改冲突 · 草稿已保留。"), error: true)
      } else {
        persistentBannerMessage = (
          .error,
          text("Could not save appearance settings. Your unsaved draft is preserved.",
               "保存外观设置失败，当前草稿已完整保留，可点击重试。"),
          true,
          false
        )
        refreshStatusBanner()
        showStatus(text("Save failed · draft kept.", "保存失败 · 草稿已保留。"), error: true)
      }
      return false
    }
  }

  @objc private func changeColor(_ sender: NSControl) {
    guard colorRows.indices.contains(sender.tag) else { return }
    let row = colorRows[sender.tag]
    row.well.isEnabled = row.toggle.state == .on
    if let next = readControls() { pushDraft(next) }
  }

  @objc private func changeShell() {
    if let next = readControls() { pushDraft(next) }
  }

  @objc private func changeTransparencyMode() {
    if let next = readControls() { pushDraft(next) }
  }

  @objc private func changeSlider(_ sender: NSSlider) {
    guard numberRows.indices.contains(sender.tag) else { return }
    let row = numberRows[sender.tag]
    sender.doubleValue = sender.doubleValue.rounded()
    row.input.stringValue = Self.formatNumber(sender.doubleValue)
    if row.isArea {
      transparencyToggle.state = .on
      followThemeToggle.state = .off
    }
    if let next = readControls() { pushDraft(next) }
  }

  func controlTextDidEndEditing(_ notification: Notification) {
    guard !suppressEditing, let input = notification.object as? NSTextField,
          numberRows.indices.contains(input.tag) else { return }
    let row = numberRows[input.tag]
    if row.isArea {
      transparencyToggle.state = .on
      followThemeToggle.state = .off
    }
    if let next = readControls() { pushDraft(next) }
  }

  private func promptProfileNameSheet(title: String, message: String, initial: String,
                                      excluding: String? = nil, onConfirm: @escaping (String) -> Void) {
    let dialog = NSAlert()
    dialog.messageText = title
    dialog.informativeText = message
    dialog.addButton(withTitle: text("Save", "保存"))
    dialog.addButton(withTitle: text("Cancel", "取消"))
    let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
    field.stringValue = initial
    dialog.accessoryView = field
    dialog.window.initialFirstResponder = field

    presentAlert(dialog) { [weak self] response in
      guard let self, response == .alertFirstButtonReturn else { return }
      dialog.window.makeFirstResponder(nil)
      guard let clean = SavedThemeOption.validatedDisplayText(field.stringValue, maximum: 64) else {
        self.promptProfileNameSheet(
          title: title,
          message: self.text("Enter 1–64 characters without control characters.", "请输入 1–64 个有效字符。"),
          initial: field.stringValue, excluding: excluding, onConfirm: onConfirm
        )
        return
      }
      let duplicate = self.profiles.keys.contains { key in
        if let excluding, key.caseInsensitiveCompare(excluding) == .orderedSame { return false }
        return key.caseInsensitiveCompare(clean) == .orderedSame
      }
      if duplicate {
        self.promptProfileNameSheet(
          title: title,
          message: self.text("A profile with this name already exists for this theme.", "此主题下已存在同名方案，请换一个名称。"),
          initial: clean, excluding: excluding, onConfirm: onConfirm
        )
        return
      }
      onConfirm(clean)
    }
  }

  private func suggestedProfileName(base: String) -> String {
    if !profiles.keys.contains(where: { $0.caseInsensitiveCompare(base) == .orderedSame }) { return base }
    for n in 2...40 {
      let candidate = "\(base) \(n)"
      if !profiles.keys.contains(where: { $0.caseInsensitiveCompare(candidate) == .orderedSame }) { return candidate }
    }
    return base
  }

  private func showStatus(_ message: String, error: Bool = false) {
    statusLabel.stringValue = message
    statusLabel.toolTip = message
    statusLabel.textColor = error ? NativeStyle.redInk : .secondaryLabelColor
  }

  private func presetTitle(_ key: String) -> String {
    switch key {
    case "author": return text("Author's preset", "作者自用")
    case "hacker-green": return text("Hacker Green", "黑客绿")
    case "heavy-frost": return text("Heavy frost", "重磨砂")
    case "night-glaze": return text("Night glaze", "暗夜釉色")
    case "readability-first": return text("Readability first", "可读优先")
    case "true-color": return text("True color", "原色直出")
    case "purple-mood": return text("Purple Mood", "紫色心情")
    default: return key
    }
  }

  private func text(_ en: String, _ zh: String) -> String { chinese ? zh : en }

  private static func formatNumber(_ number: Double) -> String {
    number.rounded() == number ? String(Int(number)) : String(number)
  }

  private static func parseHex(_ hex: String) -> NSColor {
    let rgb = UInt32(hex.dropFirst(), radix: 16) ?? 0
    return NSColor(srgbRed: CGFloat((rgb >> 16) & 255) / 255,
                   green: CGFloat((rgb >> 8) & 255) / 255,
                   blue: CGFloat(rgb & 255) / 255, alpha: 1)
  }
}
