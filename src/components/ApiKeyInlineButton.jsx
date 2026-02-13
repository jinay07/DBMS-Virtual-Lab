import { useEffect, useRef, useState } from "react";
import { getApiKey, setApiKey, clearApiKey } from "../utils/apiKeyStore";
import { useTheme } from "../context/ThemeContext";
import "../styles/ApiKeyInlineButton.css";

export default function ApiKeyDialogButton({setKey}) {
  const dialogRef = useRef(null);
  const [hasKey, setHasKey] = useState(false);
  const [input, setInput] = useState("");
  const { isDarkMode } = useTheme();

  useEffect(() => {
    setHasKey(!!getApiKey());
  }, []);

  const openDialog = () => {
    setInput("");
    dialogRef.current?.showModal();
  };

  const closeDialog = () => dialogRef.current?.close();

  const handleSave = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    setApiKey(input.trim());
    setKey(input.trim());
    setHasKey(true);
    closeDialog();
  };

  const remove = () => {
    clearApiKey();
    setHasKey(false);
    setKey("");
    closeDialog();
  };

  return (
    <>
      <div className="api-container">
        {!hasKey ? (
          /* NEW INSTRUCTION CARD */
          <div className="api-setup-card">
            <div className="card-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
            </div>
            <div className="card-content">
              <h3>Setup Gemini API</h3>
              <p>
                Before chatting, please enter your Gemini API key. 
                You can get one for free from{" "}
                <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">
                  aistudio.google.com
                </a>.
              </p>
              <button className="key-btn-primary" onClick={openDialog}>
                Enter API Key
              </button>
            </div>
          </div>
        ) : (
          /* COMPACT CONNECTED STATUS */
          <button className="api-status-pill is-connected" onClick={openDialog}>
            <span className="dot"></span>
            Gemini Connected
          </button>
        )}
      </div>

      <dialog ref={dialogRef} className="api-dialog">
        <div className="dialog-content">
          <header>
            <h2>API Configuration</h2>
            <p>Your key is stored locally in your browser.</p>
          </header>

          <form onSubmit={handleSave}>
            <input
              type="password"
              placeholder="Paste key here"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
            />

            <div className="dialog-actions">
              <button type="button" className="key-btn-ghost" onClick={closeDialog}>
                Cancel
              </button>
              <button type="submit" className="key-btn-primary">
                Save Key
              </button>
            </div>
          </form>

          {hasKey && (
            <div className="danger-zone">
              <button className="btn-remove-link" onClick={remove}>
                Remove existing key
              </button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
