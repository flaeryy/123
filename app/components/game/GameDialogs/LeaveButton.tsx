import { useRef, type ReactNode } from "react";
import "./GameDialogs.css";

type Props = {
  className: string;
  question: string;
  children: ReactNode;
  onConfirm: () => void;
  disabled?: boolean;
};

export default function LeaveButton({ className, question, children, onConfirm, disabled }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => dialog.current?.showModal()}>
        {children}
      </button>
      <dialog onKeyDown={(event) => event.stopPropagation()} ref={dialog} className="match-choice leave-confirm" aria-label={question}>
        <strong>{question}</strong>
        <div className="match-actions">
          <button type="button" className="match-primary" onClick={() => dialog.current?.close()}>
            Ostani
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              dialog.current?.close();
              onConfirm();
            }}
          >
            {children}
          </button>
        </div>
      </dialog>
    </>
  );
}
