import LeaveButton from "./GameDialogs/LeaveButton";
import type { usePractice } from "../../hooks/usePractice";
import HungarianCard from "./HungarianCard";
import "./PracticePanel.css";

export default function PracticePanel({ practice }: { practice: ReturnType<typeof usePractice> }) {
  const { snapshot, send } = practice;
  if (!snapshot) return null;
  const { state, log, fast, reveal, hands } = snapshot;

  return (
    <section className="practice-panel">
      <h3>Trening · do 201</h3>
      <p>Bez rejtinga i vremenskog ograničenja</p>
      <div className="practice-tools">
        <button type="button" aria-pressed={fast} onClick={() => send({ type: "speed" })}>
          {fast ? "Uspori botove" : "Ubrzaj botove"}
        </button>
        <button type="button" aria-pressed={reveal} onClick={() => send({ type: "reveal" })}>
          {reveal ? "Sakrij karte" : "Karte botova"}
        </button>
      </div>
      {hands.map((hand, i) => (
        <div key={i} className="practice-hand">
          <strong>{state.players[i + 1].username}</strong>
          <div>
            {hand.map((card) => (
              <HungarianCard key={card.suit + card.rank} card={card} disabled originalImage />
            ))}
          </div>
        </div>
      ))}
      <details>
        <summary>Testno dijeljenje</summary>
        <p>Pokreće novi meč. Za belu odaberi srce.</p>
        <div className="practice-tools">
          {(
            [
              ["random", "Nasumično"],
              ["bela", "Bela"],
              ["run", "Niz od četiri"],
              ["belot", "BELOT"],
            ] as const
          ).map(([scenario, label]) => (
            <button key={scenario} type="button" onClick={() => send({ type: "restart", scenario })}>
              {label}
            </button>
          ))}
        </div>
      </details>
      {state.phase === "finished" && (
        <button
          className="practice-rematch"
          type="button"
          onClick={() => send({ type: "restart", scenario: "random" })}
        >
          Revanš
        </button>
      )}
      <LeaveButton className="practice-end" question="Završiti trening?" onConfirm={() => send({ type: "stop" })}>
        Završi trening
      </LeaveButton>
      <ol>
        {log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
    </section>
  );
}
