import React from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';
import '../styles/QuerySection.css';

export default function QuerySection() {
  const { generatedQueries, databaseCode, isFinalized, finalizeDatabaseSchema, unfinalizeDatabase } = useDatabaseContext();

  const value = isFinalized && generatedQueries
    ? `-- Generated SQL Queries\n-- Ask questions about your database to generate queries\n\n${generatedQueries.trim()}`
    : isFinalized
      ? '-- Generated SQL Queries\n-- Ask questions about your database to generate queries'
      : '-- Database not finalized yet\n-- Click "Finalize DB" to lock the schema and enable query generation';

  function handleEditorWillMount(monaco) {
    monaco.editor.defineTheme("finalized-theme", {
      base: "vs",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#f8f8f8", // Light blue background to indicate finalized state
      },
    });
  }

  const handleButtonClick = () => {
    if (isFinalized) {
      // Allow editing the database
      unfinalizeDatabase();
    } else if (databaseCode) {
      // Finalize the database
      finalizeDatabaseSchema();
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
        <button
          className={`finalize-btn ${isFinalized ? 'finalized editable' : ''}`}
          onClick={handleButtonClick}
          disabled={!databaseCode && !isFinalized}
        >
          {isFinalized ? 'Edit Schema' : 'Finalize DB'}
        </button>
      </div>

      <div className="editor-wrapper">
        <Editor
          height="calc(100% - 15px)"
          defaultLanguage="sql"
          value={value}
          theme="finalized-theme"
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
          }}
        />
      </div>
    </div>
  );
}
