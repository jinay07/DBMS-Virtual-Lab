import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';
import '../styles/MigrationSection.css';
import { useTheme } from '../context/ThemeContext';

export default function MigrationSection() {
  const { databaseCode, isFinalized, migrationErrors } = useDatabaseContext();
  const { isDarkMode } = useTheme();

  const value = isFinalized && databaseCode
    ? `-- Migration Finalized\n-- Database schema has been locked\n\n${databaseCode.trim()}`
    : databaseCode
      ? `-- Migrations will appear here as you chat with AI\n\n${databaseCode.trim()}`
      : '-- Migrations will appear here as you chat with AI';

  function handleEditorWillMount(monaco) {
    monaco.editor.defineTheme("cursor-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#262626",
        "editor.foreground": "#e5e5e5",
        "editorCursor.foreground": "#f5f5f5",
        "editor.lineHighlightBackground": "#303030",
        "editorLineNumber.foreground": "#737373",
        "editor.selectionBackground": "#404040",
        "editor.inactiveSelectionBackground": "#303030",
      },
    });

    monaco.editor.defineTheme("cursor-light", {
      base: "vs",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#f8f8f8",
        "editor.foreground": "#0a0a0a",
        "editorCursor.foreground": "#000000",
        "editor.lineHighlightBackground": "#f0f0f0",
        "editorLineNumber.foreground": "#999999",
        "editor.selectionBackground": "#e0e0e0",
        "editor.inactiveSelectionBackground": "#f5f5f5",
      },
    });
  }

  return (
    <div className="migration-section-container">
      {migrationErrors.length > 0 && (
        <div className="migration-errors">
          <div className="migration-errors-header">
            ⚠️ {migrationErrors.length} Migration Error{migrationErrors.length > 1 ? 's' : ''}
          </div>
          <div className="migration-errors-list">
            {migrationErrors.map((err, idx) => (
              <div key={idx} className="migration-error-item">
                <div className="error-statement">Statement: {err.statement}</div>
                <div className="error-message">Error: {err.error}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="editor-wrapper">
        <Editor
          height="100%"
          defaultLanguage="sql"
          value={value}
          theme={isDarkMode ? "cursor-dark" : "cursor-light"}
          beforeMount={handleEditorWillMount}
          onMount={(editor) => {
            setTimeout(() => {
              editor.layout();
              const model = editor.getModel();
              if (model) {
                model.setValue(model.getValue());
              }
            }, 50);
          }}
          options={{
            readOnly: true,
            automaticLayout: true,
            wordWrap: 'on',
            minimap: { enabled: false },
            fontSize: 13,
            cursorBlinking: 'solid',
            cursorStyle: 'line',
            cursorWidth: 2,
            fontFamily: "'Fira Code', 'Monaco', 'Menlo', 'Courier New', monospace",
            lineNumbers: 'on',
            renderLineHighlight: 'line',
            scrollBeyondLastLine: true,
          }}
        />
      </div>
    </div>
  );
}