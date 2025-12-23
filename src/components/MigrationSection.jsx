import React, { useEffect } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';
import '../styles/MigrationSection.css';

export default function MigrationSection() {
  const { databaseCode, isFinalized } = useDatabaseContext();

  const value = isFinalized && databaseCode
    ? `-- Migration Finalized\n-- Database schema has been locked\n\n${databaseCode.trim()}`
    : databaseCode
    ? `-- Migrations will appear here as you chat with AI\n\n${databaseCode.trim()}`
    : '-- Migrations will appear here as you chat with AI';

    function handleEditorWillMount(monaco) {
      monaco.editor.defineTheme("my-theme", {
        base: "vs",
        inherit: true,
        rules: [],
        colors: {
          "editor.background": "#f8f8f8", // 👈 background color
        },
      });
    }

  return (
    <div className="editor-wrapper">
      <Editor
        height="calc(100% - 15px)"
        defaultLanguage="sql"
        value={value}
        theme="my-theme"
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
          automaticLayout: false,
          wordWrap: 'on',
          minimap: { enabled: false },
          fontSize: 12,
          cursorBlinking: 'solid',
          cursorStyle: 'line',
          cursorWidth: 2,
        }}
      />
    </div>
  );
}