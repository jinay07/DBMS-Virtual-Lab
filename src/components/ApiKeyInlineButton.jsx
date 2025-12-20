import { useEffect, useRef, useState } from "react";
import { getApiKey, setApiKey, clearApiKey } from "../utils/apiKeyStore";
import "../styles/ApiKeyInlineButton.css";

export default function ApiKeyDialogButton({setKey}) {
  const dialogRef = useRef(null);
  const [hasKey, setHasKey] = useState(false);
  const [input, setInput] = useState("");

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
            <div className="card-icon">🔑</div>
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