import React from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';
import '../styles/MigrationSection.css';
import { useTheme } from '../context/ThemeContext';
import { defineMonacoThemes } from '../utils/monacoThemes';

export default function MigrationSection() {
  const { databaseCode, isFinalized, migrationErrors } = useDatabaseContext();
  const { isDarkMode } = useTheme();

  const value = isFinalized && databaseCode
    ? `-- Migration Finalized\n-- Database schema has been locked\n\n${databaseCode.trim()}`
    : databaseCode
      ? `-- Migrations will appear here as you chat with AI\n\n${databaseCode.trim()}`
      : '-- Migrations will appear here as you chat with AI';

  function handleEditorWillMount(monaco) {
    defineMonacoThemes(monaco);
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
      <div className="editor-wrapper" style={{ paddingTop: '15px' }}>
        <Editor
          height="calc(100% - 15px)"
          defaultLanguage="sql"
          value={value}
          theme={isDarkMode ? "dbms-dark" : "dbms-light"}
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
            scrollBeyondLastLine: true
          }}
        />
      </div>
    </div>
  );
}