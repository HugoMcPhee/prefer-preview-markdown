# Markdown Preview Default — VS Code Extension Plan

## Goal

When a `.md` file is opened, automatically show the preview instead of the raw text editor. Provide a toggle button to switch to edit mode per-file, and remember which files are in edit mode.

## Behavior

1. **Auto-preview**: When a `.md` file opens in the text editor, automatically close it and open the markdown preview instead
2. **Edit toggle button**: An icon button in the editor title bar (visible only for `.md` files) to switch to edit mode
3. **Preview toggle button**: When in edit mode, the button switches back to preview mode
4. **Per-file memory**: Remember which files the user has toggled to edit mode (persists within session using `workspaceState`)

## VS Code APIs

### Detecting file opens
- `vscode.window.onDidChangeActiveTextEditor` — fires when active editor changes
- Check `editor.document.languageId === 'markdown'` or `editor.document.uri.fsPath.endsWith('.md')`
- Guard: skip if the file URI is in the "edit mode" set

### Closing the text editor and opening preview
- `vscode.window.tabGroups.close(tab)` — close a specific tab by finding it in `tabGroups.all`
- `vscode.commands.executeCommand('markdown.showPreview', uri)` — open preview for a URI
- Alternative: `markdown.showPreviewToSide` if we want side-by-side

### Toggle button in editor title bar
- `contributes.menus["editor/title"]` in `package.json`
- Two menu entries with mutually exclusive `when` clauses:
  - "Switch to Edit" button: `when: "resourceExtname == '.md' && !markdownPreviewDefault.editMode"`
  - "Switch to Preview" button: `when: "resourceExtname == '.md' && markdownPreviewDefault.editMode"`
- Use `vscode.commands.executeCommand('setContext', 'markdownPreviewDefault.editMode', true/false)` to toggle

### Icons
- Preview mode button (click to edit): `$(edit)` — pencil icon
- Edit mode button (click to preview): `$(open-preview)` or `$(book)` — preview/book icon

### Persisting edit-mode state
- `context.workspaceState.get<string[]>('editModeFiles', [])` — retrieve list
- `context.workspaceState.update('editModeFiles', [...])` — persist list
- This survives VS Code restarts within the same workspace

## File Structure

```
markdown-preview-default/
├── package.json          ← extension manifest, commands, menus, activation events
├── src/
│   └── extension.ts      ← all logic (~80 lines)
├── tsconfig.json
└── PLAN.md               ← this file
```

## package.json Key Parts

```jsonc
{
  "activationEvents": ["onLanguage:markdown"],
  "contributes": {
    "commands": [
      {
        "command": "markdownPreviewDefault.editMode",
        "title": "Edit Markdown",
        "icon": "$(edit)"
      },
      {
        "command": "markdownPreviewDefault.previewMode",
        "title": "Preview Markdown",
        "icon": "$(book)"
      }
    ],
    "menus": {
      "editor/title": [
        {
          "command": "markdownPreviewDefault.editMode",
          "when": "resourceExtname == '.md' && !markdownPreviewDefault.isEditMode",
          "group": "navigation"
        },
        {
          "command": "markdownPreviewDefault.previewMode",
          "when": "resourceExtname == '.md' && markdownPreviewDefault.isEditMode",
          "group": "navigation"
        }
      ]
    }
  }
}
```

## extension.ts Logic

```
activate(context):
  // Load persisted edit-mode files
  editModeFiles = Set(context.workspaceState.get('editModeFiles', []))

  // Watch for editors opening
  onDidChangeActiveTextEditor(editor):
    if not markdown → return
    if editModeFiles.has(editor.document.uri.toString()) → return
    // Close the text editor tab, open preview
    find tab in tabGroups matching this URI → close it
    executeCommand('markdown.showPreview', editor.document.uri)

  // "Edit" command — switch from preview to editor
  registerCommand('markdownPreviewDefault.editMode'):
    add current file to editModeFiles
    persist to workspaceState
    setContext('markdownPreviewDefault.isEditMode', true)
    open the file in text editor

  // "Preview" command — switch from editor to preview
  registerCommand('markdownPreviewDefault.previewMode'):
    remove current file from editModeFiles
    persist to workspaceState
    setContext('markdownPreviewDefault.isEditMode', false)
    close current tab, open preview
```

## Edge Cases

- **Debounce/guard**: The `onDidChangeActiveTextEditor` fires when we programmatically open the preview too — need a `switching` flag to prevent loops
- **Context key per-file**: `setContext` is global, so we need to update `isEditMode` every time the active editor changes (check if the current file is in the edit set)
- **New untitled markdown**: Skip auto-preview for untitled files
- **Multiple editor groups**: Use the tab's group when closing/opening

## Build & Install

```bash
npm install
npm run compile
# Package as .vsix
npx vsce package
# Install locally
code --install-extension markdown-preview-default-0.0.1.vsix
```
