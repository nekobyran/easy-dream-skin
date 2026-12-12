import AppKit
import DreamSkinCore

extension AppDelegate: ThemeAppearanceHost {
  private func runningEngineSkinVersion() -> SemanticVersion? {
    let url = stateRootURL.appendingPathComponent("state.json")
    guard let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]),
          values.isRegularFile == true,
          values.isSymbolicLink != true,
          (values.fileSize ?? 0) <= 65_536,
          let data = try? Data(contentsOf: url),
          let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let raw = object["skinVersion"] as? String else {
      return nil
    }
    return SemanticVersion(raw)
  }

  func appearanceEngineUnavailableReason(chinese: Bool) -> String? {
    let bundled = version(at: bundledEngineURL?.appendingPathComponent("VERSION"))
    let bundledLabel = bundled.map { "v\($0.description)" } ?? "v\(appVersion)"
    if installedScript(named: "edit-appearance-macos.sh") == nil || engineNeedsInstall() {
      return chinese
        ? "底层引擎尚未升级到 \(bundledLabel)（需先退出一次 Codex 完成引擎更新），暂不可实时预览或拾取。你仍可在此离线编辑并保存；退出一次 Codex 后引擎会自动升级，再点击「重新应用」即可启用实时预览。"
        : "The installed engine has not upgraded to \(bundledLabel) yet (close Codex once to finish updating), so live preview and picking are unavailable. You can still edit and save offline; quit Codex once to auto-upgrade the engine, then click Reapply."
    }
    if snapshot.codexRunning, snapshot.session == "active",
       let bundled,
       let running = runningEngineSkinVersion(),
       running < bundled {
      return chinese
        ? "Codex 当前仍挂载旧版引擎（v\(running.description)），暂不可实时预览或拾取。你仍可在此离线编辑并保存；点击「重新应用」刷新到 \(bundledLabel) 后即可启用实时预览。"
        : "Codex is still running an older injected engine (v\(running.description)). You can still edit and save offline; click Reapply to refresh to \(bundledLabel) for live preview and picking."
    }
    return nil
  }

  func appearancePreviewUnavailableReason(for editingThemeID: String, chinese: Bool, previewConnected: Bool = false) -> String? {
    if let engineReason = appearanceEngineUnavailableReason(chinese: chinese) {
      return engineReason
    }
    return snapshot.appearancePreviewUnavailableReason(
      for: editingThemeID,
      chinese: chinese,
      previewConnected: previewConnected
    )
  }

  func beginAppearanceEditing(for themeID: String) throws {
    guard savedThemes().contains(where: { $0.id == themeID }) else {
      throw CocoaError(.fileNoSuchFile)
    }
    let chinese = copy.resolvedLanguage == .chinese
    let engineReason = appearanceEngineUnavailableReason(chinese: chinese)
    let live = engineReason == nil
      && snapshot.isReadyForAppearancePreview
      && snapshot.appliedThemeID == themeID
      && activeAppearanceTheme()?.id == themeID
    let factory: NativeAppearanceWorkspaceSession.TransportFactory?
    if engineReason == nil, inWindowAppearanceSession == nil,
       let script = installedScript(named: "edit-appearance-macos.sh") {
      let language = chinese ? "zh" : "en"
      factory = { entry, save, finish in
        InWindowAppearanceSession(script: script, themeID: themeID, entry: entry,
                                  language: language, nativeControls: true,
                                  onSave: save, onFinish: finish)
      }
    } else {
      factory = nil
    }
    let cssStore = try ThemeSafeCSSStore(stateRoot: stateRootURL, themeID: themeID) { [weak self] css in
      guard let self else { throw ThemeSafeCSSError.ioFailed("Validator unavailable.") }
      try self.validateSafeCSS(css)
    }
    let workspace = try NativeAppearanceWorkspaceSession(
      url: transparencyPreferencesURL, themeID: themeID, presets: appearancePresets(),
      validateTarget: { [weak self] in
        guard let self, !self.operationInFlight,
              self.savedThemes().contains(where: { $0.id == themeID }) else {
          throw ThemeTransparencyPreferences.AppearancePreview.Conflict.preferencesChanged
        }
      }, makeTransport: factory, livePreviewEnabled: live && factory != nil, cssStore: cssStore)
    appearanceWorkspace?.end()
    appearanceWorkspace = workspace
    appearanceWorkspaceThemeID = themeID
  }

  private func validateSafeCSS(_ css: String) throws {
    guard let validatorScript = bundledScript(named: "edit-appearance-macos.sh")
      ?? installedScript(named: "edit-appearance-macos.sh") else {
      throw ThemeSafeCSSError.ioFailed("Safe CSS validator launcher is missing.")
    }
    let tempURL = fileManager.temporaryDirectory.appendingPathComponent("dreamskin-validate-\(UUID().uuidString).css")
    defer { try? fileManager.removeItem(at: tempURL) }
    try Data(css.utf8).write(to: tempURL, options: .atomic)
    try? fileManager.setAttributes([.posixPermissions: 0o600], ofItemAtPath: tempURL.path)

    let process = Process()
    let errPipe = Pipe()
    let outPipe = Pipe()
    process.executableURL = URL(fileURLWithPath: "/bin/bash")
    process.arguments = [validatorScript.path, "--validate-css", tempURL.path]
    process.standardOutput = outPipe
    process.standardError = errPipe
    try process.run()
    process.waitUntilExit()
    if process.terminationStatus != 0 {
      let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
      let raw = String(data: errData, encoding: .utf8) ?? ""
      let firstLine = raw.split(whereSeparator: \.isNewline).first.map(String.init)
        ?? (copy.resolvedLanguage == .chinese ? "Safe CSS 未通过安全校验。" : "Safe CSS failed validation.")
      throw ThemeSafeCSSError.invalid(String(firstLine.prefix(200)))
    }
  }

  func endAppearanceEditing() throws {
    appearanceWorkspace?.end()
    appearanceWorkspace = nil
    appearanceWorkspaceThemeID = nil
  }

  func loadAppearance(for themeID: String) -> ThemeAppearanceWorkspaceData {
    let prefs = (try? ThemeTransparencyPreferences.read(from: transparencyPreferencesURL)) ?? .init()
    let presetMap = appearancePresets()
    var entry = prefs.themes[themeID] ?? .init()
    if let preset = entry.appearancePreset, entry.appearancePresetEditable != true, let tpl = presetMap[preset] {
      entry = tpl
      entry.appearancePreset = preset
      entry.appearancePresetEditable = true
    }
    let workspace = appearanceWorkspaceThemeID == themeID ? appearanceWorkspace : nil
    let offlineReason = appearancePreviewUnavailableReason(for: themeID,
      chinese: copy.resolvedLanguage == .chinese, previewConnected: workspace?.isPreviewConnected == true || workspace?.isPreviewPending == true)
    workspace?.setLivePreviewEnabled(offlineReason == nil)
    if let workspace { entry = workspace.initialDraft }
    let storedProfiles = workspace?.initialProfiles ?? prefs.appearanceProfiles?[themeID] ?? .init()
    let mappedProfiles = storedProfiles.profiles.mapValues(Self.appearanceValues(from:))
    let mappedPresets = Dictionary(uniqueKeysWithValues: presetMap.map { ($0.key.rawValue, Self.appearanceValues(from: $0.value)) })
    let authored = authoredTransparency(for: themeID)
    return ThemeAppearanceWorkspaceData(
      themeID: themeID,
      current: Self.appearanceValues(from: entry),
      authoredTransparency: authored,
      selectedProfile: storedProfiles.selected,
      profiles: mappedProfiles,
      presets: mappedPresets,
      isLiveTarget: workspace?.supportsLivePreview == true,
      canEditInCodex: offlineReason == nil && themeID == snapshot.appliedThemeID,
      connectionState: offlineReason != nil ? .disconnected
        : (workspace?.previewFailure.map { .previewFailed($0) }
          ?? (workspace?.isPreviewConnected == true ? .verifiedLive
            : (workspace?.supportsLivePreview == true ? .connecting : .disconnected))),
      offlineReason: offlineReason, canOpenCodex: !snapshot.codexRunning,
      safeCSS: workspace?.initialSafeCSS ?? ((try? String(contentsOf: ThemeSafeCSSStore.savedCSSURL(stateRoot: stateRootURL, themeID: themeID), encoding: .utf8)) ?? "")
    )
  }

  func previewAppearance(for themeID: String, values: ThemeAppearanceValues) throws {
    guard appearanceWorkspaceThemeID == themeID, let workspace = appearanceWorkspace else {
      throw CocoaError(.userCancelled)
    }
    if workspace.supportsLivePreview && !workspace.isPreviewConnected {
      reactivateCodexBeforeTransaction()
    }
    try workspace.preview(workspaceEntry(values, workspace: workspace))
  }

  func previewAppearanceAsync(for themeID: String, values: ThemeAppearanceValues,
                              completion: @escaping (Result<Void, Error>) -> Void) {
    guard appearanceWorkspaceThemeID == themeID, let workspace = appearanceWorkspace else {
      completion(.failure(CocoaError(.userCancelled))); return
    }
    if workspace.supportsLivePreview && !workspace.isPreviewConnected && !workspace.isPreviewPending {
      ensureCodexVisibleForPreview(forceActivate: workspace.previewFailure != nil)
    }
    workspace.previewAsync(workspaceEntry(values, workspace: workspace), completion: completion)
  }

  private func workspaceEntry(_ values: ThemeAppearanceValues,
                              workspace: NativeAppearanceWorkspaceSession) -> ThemeTransparencyPreferences.Entry {
    values == Self.appearanceValues(from: workspace.initialDraft)
      ? workspace.initialDraft : Self.preferenceEntry(from: values)
  }

  func previewSafeCSSAsync(for themeID: String, css: String, completion: @escaping (Result<Void, Error>) -> Void) {
    guard appearanceWorkspaceThemeID == themeID, let workspace = appearanceWorkspace else {
      completion(.failure(CocoaError(.userCancelled))); return
    }
    if workspace.supportsLivePreview && !workspace.isPreviewConnected && !workspace.isPreviewPending {
      ensureCodexVisibleForPreview(forceActivate: workspace.previewFailure != nil)
    }
    workspace.previewSafeCSSAsync(css, completion: completion)
  }

  func setPickPartModeAsync(for themeID: String, active: Bool, completion: @escaping (Result<Void, Error>) -> Void) {
    guard appearanceWorkspaceThemeID == themeID, let workspace = appearanceWorkspace else {
      completion(.failure(CocoaError(.userCancelled))); return
    }
    if active {
      reactivateCodexBeforeTransaction()
    }
    workspace.setPickModeAsync(active, completion: completion)
  }

  func highlightPartAsync(for themeID: String, part: SafeCSSPart?) {
    guard appearanceWorkspaceThemeID == themeID, let workspace = appearanceWorkspace else { return }
    workspace.highlightPartAsync(part?.rawValue)
  }

  func setPickedPartHandler(_ handler: ((String?) -> Void)?) {
    appearanceWorkspace?.onPickedPart = handler
  }

  func saveAppearance(for themeID: String, values: ThemeAppearanceValues,
                      selectedProfile: String?, profiles: [String: ThemeAppearanceValues]) throws {
    try saveAppearance(for: themeID, values: values, selectedProfile: selectedProfile, profiles: profiles, safeCSS: nil)
  }

  func saveAppearance(for themeID: String, values: ThemeAppearanceValues,
                      selectedProfile: String?, profiles: [String: ThemeAppearanceValues], safeCSS: String?) throws {
    guard appearanceWorkspaceThemeID == themeID, let workspace = appearanceWorkspace else {
      throw CocoaError(.userCancelled)
    }
    var profileSet = ThemeTransparencyPreferences.AppearanceProfiles()
    profileSet.selected = selectedProfile
    for (name, item) in profiles {
      if let original = workspace.initialProfiles.profiles[name], Self.appearanceValues(from: original) == item {
        profileSet.profiles[name] = original
      } else {
        profileSet.profiles[name] = Self.preferenceEntry(from: item).profileSettings
      }
    }
    do {
      try workspace.save(workspaceEntry(values, workspace: workspace), profiles: profileSet, safeCSS: safeCSS)
    } catch is ThemeTransparencyPreferences.AppearancePreview.Conflict {
      throw ThemeAppearanceSaveError.conflict(copy.resolvedLanguage == .chinese
        ? "外观设置已在其他位置更改。草稿已保留，请重新载入后再保存。"
        : "Appearance changed elsewhere. Your draft is kept; reload the latest settings before saving.")
    } catch ThemeSafeCSSError.conflict {
      throw ThemeAppearanceSaveError.conflict(copy.resolvedLanguage == .chinese
        ? "主题 CSS 已在其他位置更改。草稿已保留，请重新载入后再保存。"
        : "Theme CSS changed elsewhere. Your draft is kept; reload the latest settings before saving.")
    } catch let cssError as ThemeSafeCSSError {
      throw ThemeAppearanceSaveError.failed(cssError.localizedDescription)
    }
    rebuildMenu()
  }

  func copyAppearance(from sourceThemeID: String, values: ThemeAppearanceValues, to targetThemeID: String) throws {
    let prefs = try ThemeTransparencyPreferences.read(from: transparencyPreferencesURL)
    var existingProfiles = prefs.appearanceProfiles?[targetThemeID] ?? .init()
    existingProfiles.selected = nil
    var session = ThemeTransparencyPreferences.AppearancePreview(
      url: transparencyPreferencesURL, themeID: targetThemeID,
      original: prefs.themes[targetThemeID], originalProfiles: prefs.appearanceProfiles?[targetThemeID]
    )
    try session.save(Self.preferenceEntry(from: values).profileSettings, profiles: existingProfiles)
    rebuildMenu()
  }

  private func authoredTransparency(for themeID: String) -> Double {
    let url = themesURL.appendingPathComponent(themeID).appendingPathComponent("theme.json")
    guard let data = try? Data(contentsOf: url, options: [.mappedIfSafe]), data.count <= 1_048_576,
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let colors = obj["colors"] as? [String: Any] else { return 30 }
    return Double(authoredThemeTransparency(panel: colors["panel"] as? String))
  }

  private static func appearanceValues(from entry: ThemeTransparencyPreferences.Entry) -> ThemeAppearanceValues {
    var v = ThemeAppearanceValues()
    v.shell = entry.appearanceOverrides?.shell?.rawValue
    v.overlayColor = entry.appearanceOverrides?.overlayColor
    v.imageFocusX = entry.appearanceOverrides?.imageFocusX
    v.imageFocusY = entry.appearanceOverrides?.imageFocusY
    v.imageZoom = entry.appearanceOverrides?.imageZoom
    v.overlayOpacity = entry.appearanceOverrides?.overlayOpacity
    v.textColor = entry.appearanceOverrides?.textColor
    v.mutedColor = entry.appearanceOverrides?.mutedColor
    v.accentColor = entry.appearanceOverrides?.accentColor
    v.caretColor = entry.appearanceOverrides?.caretColor
    v.composerColor = entry.appearanceOverrides?.composerColor
    v.composerBlur = entry.appearanceOverrides?.composerBlur
    v.menuColor = entry.appearanceOverrides?.menuColor
    v.menuTransparency = entry.appearanceOverrides?.menuTransparency
    v.menuBlur = entry.appearanceOverrides?.menuBlur
    v.borderOpacity = entry.appearanceOverrides?.borderOpacity
    v.transparencyEnabled = entry.transparencyEnabled ?? true
    v.followTheme = entry.followTheme ?? false
    v.globalTransparency = entry.transparency
    v.sidebar = entry.surfaceTransparency?.sidebar
    v.message = entry.surfaceTransparency?.message
    v.messageFocused = entry.surfaceTransparency?.messageFocused
    v.composer = entry.surfaceTransparency?.composer
    v.composerFocused = entry.surfaceTransparency?.composerFocused
    v.presetKey = entry.appearancePreset?.rawValue
    return v
  }

  private static func preferenceEntry(from v: ThemeAppearanceValues) -> ThemeTransparencyPreferences.Entry {
    var overrides = ThemeTransparencyPreferences.AppearanceOverrides()
    overrides.shell = v.shell.flatMap(ThemeTransparencyPreferences.AppearanceShell.init(rawValue:))
    overrides.overlayColor = v.overlayColor
    overrides.imageFocusX = v.imageFocusX
    overrides.imageFocusY = v.imageFocusY
    overrides.imageZoom = v.imageZoom
    overrides.overlayOpacity = v.overlayOpacity
    overrides.textColor = v.textColor
    overrides.mutedColor = v.mutedColor
    overrides.accentColor = v.accentColor
    overrides.caretColor = v.caretColor
    overrides.composerColor = v.composerColor
    overrides.composerBlur = v.composerBlur
    overrides.menuColor = v.menuColor
    overrides.menuTransparency = v.menuTransparency
    overrides.menuBlur = v.menuBlur
    overrides.borderOpacity = v.borderOpacity

    var surfaces = ThemeTransparencyPreferences.Surfaces()
    surfaces.sidebar = v.sidebar
    surfaces.message = v.message
    surfaces.messageFocused = v.messageFocused
    surfaces.composer = v.composer
    surfaces.composerFocused = v.composerFocused

    var entry = ThemeTransparencyPreferences.Entry()
    entry.transparency = v.globalTransparency
    entry.surfaceTransparency = surfaces.isEmpty ? nil : surfaces
    entry.transparencyEnabled = v.transparencyEnabled ? nil : false
    entry.followTheme = v.followTheme ? true : nil
    entry.appearanceOverrides = overrides.isEmpty ? nil : overrides
    if let preset = v.presetKey.flatMap(ThemeTransparencyPreferences.AppearancePreset.init(rawValue:)) {
      entry.appearancePreset = preset
      entry.appearancePresetEditable = true
    }
    return entry
  }
}
