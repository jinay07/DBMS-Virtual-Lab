import React, { useState } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';
import '../styles/QuerySection.css';
import { useTheme } from '../context/ThemeContext';
import { defineMonacoThemes } from '../utils/monacoThemes';

export default function QuerySection() {
  const { generatedQueries, databaseCode, isFinalized, finalizeDatabaseSchema } = useDatabaseContext();
  const [isFinalizing, setIsFinalizing] = useState(false);
  const { isDarkMode } = useTheme();

  const value = isFinalized && generatedQueries
    ? `-- Generated SQL Queries\n-- Ask questions about your database to generate queries\n\n${generatedQueries.trim()}`
    : isFinalized
      ? '-- Generated SQL Queries\n-- Ask questions about your database to generate queries'
      : '-- Database not finalized yet\n-- Click "Finalize DB" to lock the schema and enable query generation';

  function handleEditorWillMount(monaco) {
    defineMonacoThemes(monaco);
  }

  const handleButtonClick = async () => {
    if (databaseCode && !isFinalized) {
      setIsFinalizing(true);
      try {
        await finalizeDatabaseSchema();
      } finally {
        // Small delay to show the loading state
        setTimeout(() => setIsFinalizing(false), 300);
      }
    }
  };

  return (
    <div className="query-section">
      <div className="query-header">
        <div className="query-info">
          {isFinalized ? (
            <div className="finalized-badge">
              Database Finalized - Query Mode Active
            </div>
          ) : (
            <div className="not-finalized-message">
              Database not finalized. Click "Finalize DB" to enable query generation.
            </div>
          )}
        </div>
        {!isFinalized && (
          <button
            className="finalize-btn"
            onClick={handleButtonClick}
            disabled={!databaseCode || isFinalizing}
          >
            {isFinalizing ? (
              <>
                <span className="loading-spinner"></span>
                Finalizing...
              </>
            ) : (
              'Finalize DB'
            )}
          </button>
        )}
      </div>

      <div className="editor-wrapper">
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
            scrollBeyondLastLine: true,
          }}
        />
      </div>
    </div>
  );
}
