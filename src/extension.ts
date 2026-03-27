import * as vscode from "vscode";

const PREVIEW_EDITOR_ID = "vscode.markdown.preview.editor";

let editModeFiles: Set<string>;
let switching = false;

export function activate(context: vscode.ExtensionContext) {
  editModeFiles = new Set(
    context.workspaceState.get<string[]>("editModeFiles", [])
  );

  // Handle the editor that's already open when we activate
  const currentEditor = vscode.window.activeTextEditor;
  if (currentEditor) {
    autoPreview(currentEditor);
  }

  context.subscriptions.push(
    // Watch for text editors opening — auto-switch markdown to preview
    vscode.window.onDidChangeActiveTextEditor(async (editor) => {
      if (switching) return;
      if (editor) {
        await autoPreview(editor);
      }
    }),

    // Pencil button: switch from preview to text editor
    vscode.commands.registerCommand(
      "markdownPreviewDefault.editMode",
      async () => {
        const uri = getActiveMarkdownUri();
        if (!uri) return;

        editModeFiles.add(uri.toString());
        await context.workspaceState.update("editModeFiles", [
          ...editModeFiles,
        ]);

        switching = true;
        try {
          const viewColumn = getActiveViewColumn();
          const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
          if (activeTab) {
            await vscode.window.tabGroups.close(activeTab);
          }
          await vscode.commands.executeCommand(
            "vscode.openWith",
            uri,
            "default",
            viewColumn
          );
        } finally {
          switching = false;
        }
      }
    ),

    // Eye button: switch from text editor back to preview
    vscode.commands.registerCommand(
      "markdownPreviewDefault.previewMode",
      async () => {
        const uri = getActiveMarkdownUri();
        if (!uri) return;

        editModeFiles.delete(uri.toString());
        await context.workspaceState.update("editModeFiles", [
          ...editModeFiles,
        ]);

        switching = true;
        try {
          const viewColumn = getActiveViewColumn();
          const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
          if (activeTab) {
            await vscode.window.tabGroups.close(activeTab);
          }
          await vscode.commands.executeCommand(
            "vscode.openWith",
            uri,
            PREVIEW_EDITOR_ID,
            viewColumn
          );
        } finally {
          switching = false;
        }
      }
    )
  );
}

/** If this text editor is a markdown file not in edit mode, replace it with preview */
async function autoPreview(editor: vscode.TextEditor) {
  if (switching) return;
  if (editor.document.languageId !== "markdown") return;
  if (editor.document.uri.scheme !== "file") return;
  if (editModeFiles.has(editor.document.uri.toString())) return;

  const uri = editor.document.uri;
  const viewColumn = editor.viewColumn ?? vscode.ViewColumn.Active;

  switching = true;
  try {
    const tab = findTextEditorTabForUri(uri);
    if (tab) {
      await vscode.window.tabGroups.close(tab);
    }
    await vscode.commands.executeCommand(
      "vscode.openWith",
      uri,
      PREVIEW_EDITOR_ID,
      viewColumn
    );
  } finally {
    switching = false;
  }
}

function getActiveMarkdownUri(): vscode.Uri | undefined {
  // Try active text editor first
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === "markdown") {
    return editor.document.uri;
  }

  // Fall back to active tab input (covers custom editor / preview tabs)
  const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
  if (activeTab?.input && typeof activeTab.input === "object") {
    const input = activeTab.input as { uri?: vscode.Uri };
    if (input.uri?.fsPath?.endsWith(".md")) {
      return input.uri;
    }
  }

  return undefined;
}

function getActiveViewColumn(): vscode.ViewColumn {
  const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
  return activeTab?.group.viewColumn ?? vscode.ViewColumn.Active;
}

function findTextEditorTabForUri(uri: vscode.Uri): vscode.Tab | undefined {
  const uriStr = uri.toString();
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (tab.input instanceof vscode.TabInputText) {
        if (tab.input.uri.toString() === uriStr) {
          return tab;
        }
      }
    }
  }
  return undefined;
}

export function deactivate() {}
