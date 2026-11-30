import React, { useEffect, useRef, useState } from "react";
import api from "../../utils/api";
import styles from "./AIChatDrawer.module.css";

/**
 * Renders inline formatting (**bold**, *italic*, `code`) as safe React elements
 * without dangerouslySetInnerHTML.
 */
function renderInline(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(<code key={key++}>{token.slice(1, -1)}</code>);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length ? parts : text;
}

/**
 * Cleans stray LLM punctuation artifacts (e.g. code-style // comments or
 * trailing semicolons) while preserving URLs, then renders paragraphs,
 * headings, and bullet/numbered lists cleanly.
 */
function FormattedMessage({ text }) {
  const cleaned = String(text || "")
    .replace(/(^|\s)\/\/(?!\/)/g, "$1")
    .replace(/;\s*$/gm, "")
    .trim();

  const lines = cleaned.split(/\r?\n/);
  const blocks = [];
  let listType = null;
  let listItems = [];

  const flushList = () => {
    if (!listItems.length) return;
    const Tag = listType === "ol" ? "ol" : "ul";
    blocks.push(
      <Tag key={`list-${blocks.length}`} className={styles.msgList}>
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </Tag>
    );
    listType = null;
    listItems = [];
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      blocks.push(
        <h4 key={`h-${blocks.length}`} className={styles.msgHeading}>
          {renderInline(headingMatch[1])}
        </h4>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listType && listType !== "ul") flushList();
      listType = "ul";
      listItems.push(bulletMatch[1]);
      return;
    }

    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (listType && listType !== "ol") flushList();
      listType = "ol";
      listItems.push(numMatch[1]);
      return;
    }

    flushList();
    blocks.push(
      <p key={`p-${blocks.length}`} className={styles.msgPara}>
        {renderInline(line)}
      </p>
    );
  });

  flushList();

  return <div className={styles.formattedMsg}>{blocks}</div>;
}

export default function AIChatDrawer({ open, onClose }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (open) fetchHistory();
  }, [open]);

  useEffect(() => {
    if (open) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, open]);

  async function fetchHistory() {
    try {
      const res = await api.get("/ai-chat/chat/history");
      setMessages(res.data.history || []);
    } catch (err) {
      console.error("History fetch error", err);
    }
  }

  async function sendMessage() {
    if (!input.trim() || sending) return;

    const userMsg = { role: "user", message: input.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await api.post("/ai-chat/chat/message", {
        message: userMsg.message,
      });

      setMessages((prev) => [...prev, res.data.reply]);
    } catch (err) {
      console.error("Send error", err);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          message: "Unable to reach the AI coach right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  if (!open) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>AI Habit Coach</h3>
          <button type="button" onClick={onClose} aria-label="Close coach">
            ✕
          </button>
        </header>

        <div className={styles.chat}>
          {messages.map((m, i) => (
            <div
              key={i}
              className={m.role === "user" ? styles.user : styles.ai}
            >
              {m.role === "user" ? (
                m.message
              ) : (
                <FormattedMessage text={m.message} />
              )}
            </div>
          ))}
          {sending && <div className={styles.ai}>Thinking...</div>}
          <div ref={chatEndRef} />
        </div>

        <footer>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about habits, streaks, discipline..."
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            disabled={sending}
          />
          <button type="button" onClick={sendMessage} disabled={sending || !input.trim()}>
            Send
          </button>
        </footer>
      </div>
    </div>
  );
}
