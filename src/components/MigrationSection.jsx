import React, { useRef, useEffect, useState } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import Editor from '@monaco-editor/react';
import '../styles/MigrationSection.css';

export default function MigrationSection() {
  const [isScrolled, setIsScrolled] = useState(false);
  const editorWrapperRef = useRef(null);
  const { databaseCode } = useDatabaseContext();

  useEffect(() => {
    const handleScroll = (event) => {
      setIsScrolled(event.target.scrollTop > 5);
    };

    const editorContainer = editorWrapperRef.current?.querySelector('.monaco-editor');
    if (editorContainer) {
      const scrollableElement = editorContainer.querySelector('.monaco-scrollable-element');
      if (scrollableElement) {
        scrollableElement.addEventListener('scroll', handleScroll);
        
        return () => {
          scrollableElement.removeEventListener('scroll', handleScroll);
        };
      }
    }
  }, []);

  const editorValue = databaseCode 
    ? `-- Migrations will appear here as you chat with AI\n\n${databaseCode.trim()}`
    : '-- Migrations will appear here as you chat with AI';

  useEffect(() => {
    // Scroll Monaco Editor to top when value changes
    const editorContainer = editorWrapperRef.current?.querySelector('.monaco-editor');
    if (editorContainer) {
      const scrollableElement = editorContainer.querySelector('.monaco-scrollable-element');
      if (scrollableElement) {
        scrollableElement.scrollTop = 0;
      }
    }
  }, [databaseCode]);

  return (
    <section className="migration-section-editor-wrapper" ref={editorWrapperRef}>
      <div className={`editor-header ${isScrolled ? 'scrolled' : ''}`}></div>
      <Editor
        height="calc(100% - 40px)" // account for both top and bottom headers
        defaultLanguage="sql"
        value={editorValue}
        theme={{
          base: 'vs',
          inherit: true,
          rules: [],
          colors: {
            // ensure the cursor is always black
            'editorCursor.foreground': '#000000'
          }
        }}
        options={{
          readOnly: true,
          fontSize: 13,
          lineNumbers: 'on',
          lineNumbersMinChars: 4,
          lineDecorationsWidth: 20,
          minimap: { enabled: false },
          wordWrap: 'on',
          wordSeparators: "`~!@#$%^&*()-=+[]{}\\|;:'\",.<>/?",
          // make the cursor solid (never disappears) and 2px wide
          cursorBlinking: 'solid',
          cursorStyle: 'line',
          cursorWidth: 2,
          renderIndentGuides: true,
          renderLineHighlight: 'all',
          stickyScroll: { enabled: false },
          scrollbar: {
            verticalScrollbarSize: 13,
            horizontalScrollbarSize: 8,
            verticalSliderSize: 13,
            horizontalSliderSize: 8,
            handleMouseWheel: true
          },
          scrollBeyondLastLine: true
        }}
      />
      <div className="editor-footer"></div>
    </section>
  );
}