
"use client";

import { useEffect, useRef } from "react";
import "./ChatPanel.css";
import type { ChatMessage } from "./chat.types";

type ChatPanelProps = {
    mobileOpen?: boolean;
    avatars?: Record<string, number>;
    messages: ChatMessage[];
    currentUserId?: number;
    input: string;
    onInputChange?: (value: string) => void;
    onSend?: () => void;
    variant?: "game" | "room";
    title?: string;
    eyebrow?: string;
    showLiveDot?: boolean;
    emptyMessage?: string;
};

export default function ChatPanel({
    messages,
    mobileOpen = false,
    avatars,
    currentUserId,
    input,
    onInputChange,
    onSend,
    variant = "game",
    title = "CHAT SOBE",
    eyebrow,
    showLiveDot = false,
    emptyMessage = "Još nema poruka u ovoj partiji.",
}: ChatPanelProps) {
    const list = useRef<HTMLDivElement>(null);
    const followLatest = useRef(true);
    const last = messages[messages.length - 1];

    useEffect(() => {
        if (!mobileOpen || !list.current) return;
        const element = list.current;
        followLatest.current = true;
        const scrollToLatest = () => {
            if (followLatest.current) element.scrollTop = element.scrollHeight;
        };
        scrollToLatest();
        const observer = new ResizeObserver(scrollToLatest);
        observer.observe(element);
        return () => observer.disconnect();
    }, [mobileOpen]);

    useEffect(() => {
        if (!mobileOpen || !list.current) return;
        if (followLatest.current || last?.userId === currentUserId) {
            list.current.scrollTop = list.current.scrollHeight;
        }
    }, [mobileOpen, last?.id, last?.userId, currentUserId]);

    return (
        <section
            className={
                variant === "room"
                    ? "room-chat-panel waiting-room-chat"
                    : "game-chat-panel"
            }
        >
            <div
                className={
                    variant === "room"
                        ? "room-chat-header"
                        : "game-chat-header"
                }
            >
                <div>
                    {eyebrow && <span className="waiting-room-eyebrow">{eyebrow}</span>}
                    {variant === "room" ? <h2>{title}</h2> : <h4>{title}</h4>}
                </div>

                {showLiveDot && <span className="room-chat-live-dot" title="Chat uživo" />}
            </div>

            <div
                ref={list}
                onScroll={(event) => {
                    const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
                    followLatest.current = scrollHeight - scrollTop - clientHeight < 32;
                }}
                className={
                    variant === "room"
                        ? "room-chat-messages"
                        : "game-chat-messages"
                }
            >
                {messages.length === 0 ? (
                    <p className={variant === "room" ? "room-chat-empty" : "game-chat-empty"}>
                        {emptyMessage}
                    </p>
                ) : (
                    messages.map((message) => (
                        <div
                            key={message.id}
                            className={
                                message.userId === currentUserId
                                    ? variant === "room"
                                        ? "room-chat-message self"
                                        : "game-chat-message self"
                                    : variant === "room"
                                        ? "room-chat-message"
                                        : "game-chat-message"
                            }
                        >
                            {avatars?.[message.username] && (
                                <img className="match-chat-avatar" alt=""
                                    src={`/avatars/avatar-${String(avatars[message.username]).padStart(2, "0")}.png`} />
                            )}
                            <strong>{message.username}</strong>
                            <span>{message.message}</span>
                        </div>
                    ))
                )}
            </div>

            <div
                className={
                    variant === "room"
                        ? "room-chat-input-row"
                        : "game-chat-input-row"
                }
            >
                <input
                    type="text"
                    value={input}
                    onChange={(event) => onInputChange?.(event.target.value)}
                    aria-label="Napiši poruku"
                    placeholder="Napiši poruku..."
                    maxLength={300}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") {
                            event.preventDefault();
                            onSend?.();
                        }
                    }}
                />

                <button
                    type="button"
                    className="primary-button"
                    onClick={onSend}
                    aria-label="Pošalji poruku"
                    title="Pošalji poruku"
                >
                    ↑
                </button>
            </div>
        </section>
    );
}
