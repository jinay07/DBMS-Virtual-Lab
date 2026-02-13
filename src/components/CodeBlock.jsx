import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import '../styles/CodeBlock.css';
import { useTheme } from '../context/ThemeContext';

const CodeBlock = ({ language, children, status, error, onFix }) => {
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
    const darkTheme = {
      base: "vs-dark",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#262626",
        "editor.foreground": "#e5e5e5",
        "editorCursor.foreground": "#e5e5e5",
        "editor.lineHighlightBackground": "#303030",
        "editorLineNumber.foreground": "#737373",
        "editor.selectionBackground": "#404040",
        "editor.inactiveSelectionBackground": "#303030",
      },
    };

    const lightTheme = {
      base: "vs",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#f8fafc",
        "editor.foreground": "#24292f",
        "editorCursor.foreground": "#24292f",
        "editor.lineHighlightBackground": "#f8fafc",
        "editorLineNumber.foreground": "#e0e0e0",
        "editor.selectionBackground": "#e0e0e0",
        "editor.inactiveSelectionBackground": "#f5f5f5",
      },
    };

    monaco.editor.defineTheme("codeblock-dark", darkTheme);
    monaco.editor.defineTheme("codeblock-light", lightTheme);
  }

  function handleEditorDidMount() {
    setIsLoading(false);
  }

  const lineCount = children.split('\n').length;
  const estimatedHeight = Math.min(lineCount * 19 + 24, 400);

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
        </div>
        <div className="header-right">
          {/* Status Indicator */}
          {status === 'success' && (
            <div className="status-badge success" title="Executed successfully">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>Applied</span>
            </div>
          )}

          {status === 'error' && (
            <div className="status-badge error" title={error || "Execution failed"}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
              <span>Error</span>
            </div>
          )}

          {status === 'error' && onFix && (
            <button
              className="fix-btn"
              onClick={onFix}
              title="Ask AI to fix this error"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
              </svg>
              Fix
            </button>
          )}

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
          height: '100%',
          paddingLeft: '16px'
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
                top: 16,
                bottom: 12,
              },
            }}
          />
        </div>
      </div>
      {/* Error Message Display */}
      {status === 'error' && error && !isCollapsed && (
        <div className="code-block-error">
          {error}
        </div>
      )}
    </div >
  );
};

export default CodeBlock;
