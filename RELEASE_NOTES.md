# Easy Dream Skin · Nahida Edition v1.6.0

**中文** · [English](https://github.com/nekobyran/easy-dream-skin/blob/v1.6.0/docs/releases/v1.6.0-en.md)

Windows 10 / 11 x64 正式版。主题管理器和托盘从 [nekobyran/easy-dream-skin](https://github.com/nekobyran/easy-dream-skin/releases/latest) 检查正式版更新。v1.5.6 和 v1.6.0 测试版用户均可升级。

## 本次更新

- 在原生主题库中导入 ZIP、切换壁纸，分别调整侧栏、消息和输入框。导入不自动应用。
- 顶部灵动岛显示运行、完成、问题和报错数量。展开网格即可跳转到侧栏已加载的对话。打开问题不会误清待办，回答后恢复运行时同步清除。
- 输入框和回复按总字数调整逐字入场速度。一次插入超过 512 个 UTF-16 单元时直接显示，避免大量动画拖慢输入。
- 可查看本轮速度、并发对话、额度和估算费用。估算会受并发使用影响，不是账单。在 DreamSkin 的「设置与维护」中手动添加 OpenCode Go 密钥，周额度面板可显示最多 8 个账户的余额。密钥按当前 Windows 用户加密保存在本机，仅发送给 OpenCode 查询额度。

## 升级和对话维护

主题管理器默认在后台下载并校验正式版，安装前需要确认。安装时请先保存工作并正常退出 Codex。已保存主题和个人设置保留在本机。

默认尝试继续因桌面退出而中断的本地任务，可能调用工具并消耗额度。托盘运行时也能为普通版记录未完成的主对话轮次。下次换肤启动后会核对原轮次和原生继续按钮。已完成、手动停止或仍在等待输入的任务不会自动续跑。

[Windows 安装说明](https://github.com/nekobyran/easy-dream-skin/blob/v1.6.0/docs/install-windows.md) · [完整变更](https://github.com/nekobyran/easy-dream-skin/compare/v1.5.6...v1.6.0) · [许可和致谢](https://github.com/nekobyran/easy-dream-skin/blob/v1.6.0/NOTICE.md)
