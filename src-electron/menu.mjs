export function applicationMenu(messages, isMac, debug) {
  const { appName, menu } = messages;
  const item = (role) => ({ role, label: menu[role] });
  const separator = { type: "separator" };
  return [
    ...(isMac
      ? [
          {
            label: appName,
            submenu: [
              item("about"),
              separator,
              item("services"),
              separator,
              item("hide"),
              item("hideOthers"),
              item("unhide"),
              separator,
              item("quit"),
            ],
          },
        ]
      : []),
    { label: menu.file, submenu: [item(isMac ? "close" : "quit")] },
    {
      label: menu.edit,
      submenu: [
        item("undo"),
        item("redo"),
        separator,
        item("cut"),
        item("copy"),
        item("paste"),
        ...(isMac ? [item("pasteAndMatchStyle")] : []),
        item("delete"),
        item("selectAll"),
      ],
    },
    {
      label: menu.view,
      submenu: [
        item("reload"),
        item("forceReload"),
        ...(debug ? [item("toggleDevTools")] : []),
        separator,
        item("resetZoom"),
        item("zoomIn"),
        item("zoomOut"),
        separator,
        item("togglefullscreen"),
      ],
    },
    {
      label: menu.window,
      submenu: [
        item("minimize"),
        ...(isMac ? [item("zoom"), item("front")] : [item("close")]),
      ],
    },
  ];
}
