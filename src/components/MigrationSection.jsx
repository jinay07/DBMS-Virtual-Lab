import React, { useEffect } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';

export default function MigrationSection() {
  const { databaseCode } = useDatabaseContext();

  const value = databaseCode
    ? `-- Migrations will appear here as you chat with AI\n\n${databaseCode.trim()}`
    : '-- Migrations will appear here as you chat with AI';

  return (
    <Editor
      height="90vh"
      defaultLanguage="sql"
      value={value}
      theme="vs-light"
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
  );
}