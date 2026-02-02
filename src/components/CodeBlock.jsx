import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import '../styles/CodeBlock.css';
import { useTheme } from '../context/ThemeContext';

const CodeBlock = ({ language, children }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { isDarkMode } = useTheme();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy code: ', err);
    }
  };

  const getLanguageDisplay = (lang) => {
    if (!lang) return 'Code';
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  };

  function handleEditorWillMount(monaco) {
    monaco.editor.defineTheme(isDarkMode ? "codeblock-dark" : "codeblock-light", {
      base: isDarkMode ? "vs-dark" : "vs",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": isDarkMode ? "#262626" : "#f8fafc",
        "editor.foreground": isDarkMode ? "#e5e5e5" : "#24292f",
        "editorCursor.foreground": isDarkMode ? "#e5e5e5" : "#24292f",
        "editor.lineHighlightBackground": isDarkMode ? "#303030" : "#f8fafc",
        "editorLineNumber.foreground": isDarkMode ? "#737373" : "#e0e0e0",
        "editor.selectionBackground": isDarkMode ? "#404040" : "#e0e0e0",
        "editor.inactiveSelectionBackground": isDarkMode ? "#303030" : "#f5f5f5",
      },
    });
  }

  function handleEditorDidMount() {
    setIsLoading(false);
  }

  const lineCount = children.split('\n').length;
  const estimatedHeight = Math.min(lineCount * 22 + 32, 400);

  return (
    <div className={`code-block-container ${isCollapsed ? 'collapsed' : ''}`}>
      <div className="code-block-header">
        <div className="header-left">
          <button 
            className="collapse-btn"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? "Expand code" : "Collapse code"}
          >
            <svg 
              width="14" 
              height="14" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2"
              style={{ 
                transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease'
              }}
            >
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
          <span className="code-language">{getLanguageDisplay(language)}</span>
          <span className="line-count">{lineCount} lines</span>
        </div>
        <button 
          className="copy-button"
          onClick={handleCopy}
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              Copied!
            </>
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              Copy
            </>
          )}
        </button>
      </div>
      <div 
        className={`code-block-editor ${isCollapsed ? 'collapsed' : ''}`}
        style={{ 
          height: isCollapsed ? '0px' : `${estimatedHeight}px`,
          overflow: 'hidden',
          transition: 'height 0.3s ease, opacity 0.2s ease',
          opacity: isCollapsed ? 0 : 1,
          backgroundColor: isDarkMode ? '#262626' : '#f8fafc'
        }}
      >
        <div style={{ 
          opacity: isLoading ? 0 : 1, 
          transition: 'opacity 0.15s ease',
          height: '100%'
        }}>
        <Editor
          height="100%"
          defaultLanguage={language || 'sql'}
          value={children}
          theme={isDarkMode ? "codeblock-dark" : "codeblock-light"}
          beforeMount={handleEditorWillMount}
          onMount={handleEditorDidMount}
          options={{
            readOnly: true,
            automaticLayout: true,
            wordWrap: 'off',
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'Fira Code', 'Monaco', 'Menlo', 'Courier New', monospace",
            lineNumbers: 'off',
            renderLineHighlight: 'none',
            scrollBeyondLastLine: false,
            glyphMargin: false,
            folding: false,
            lineDecorationsWidth: 0,
            lineNumbersMinChars: 0,
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            overviewRulerBorder: false,
            scrollbar: {
              vertical: 'hidden',
              horizontal: 'auto',
              useShadows: false,
              verticalScrollbarSize: 0,
              horizontalScrollbarSize: 8,
            },
            padding: {
              top: 12,
              bottom: 12,
              left: 16,
              right: 16,
            },
          }}
        />
        </div>
      </div>
    </div>
  );
};

export default CodeBlock;
