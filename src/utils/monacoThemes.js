export const monacoThemes = {
    dark: {
        base: "vs-dark",
        inherit: true,
        rules: [],
        colors: {
            "editor.background": "#1a1a1a",
            "editor.foreground": "#e5e5e5",
            "editorCursor.foreground": "#f5f5f5",
            "editor.lineHighlightBackground": "#303030",
            "editorLineNumber.foreground": "#737373",
            "editor.selectionBackground": "#404040",
            "editor.inactiveSelectionBackground": "#303030",
        },
    },
    light: {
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
    },
    chat: {
        dark: {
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
        },
        light: {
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
        }
    }
};

export const defineMonacoThemes = (monaco) => {
    monaco.editor.defineTheme("dbms-dark", monacoThemes.dark);
    monaco.editor.defineTheme("dbms-light", monacoThemes.light);
    monaco.editor.defineTheme("dbms-chat-dark", monacoThemes.chat.dark);
    monaco.editor.defineTheme("dbms-chat-light", monacoThemes.chat.light);
};
