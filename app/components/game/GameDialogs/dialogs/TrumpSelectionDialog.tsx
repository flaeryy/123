import "./TrumpSelectionDialog.css";
import type { BelotSuit } from "../../GameTable";

interface TrumpSelectionDialogProps {
  canChooseTrump: boolean;
  //Da se zna da je djelitelj
  canPassTrump: boolean;
  trumpTurnPlayerNumber: number | undefined;
  suitOrder: BelotSuit[];
  suits: Record<
    BelotSuit,
    {
      name: string;
      icon: string;
      red: boolean;
    }
  >;
  onChooseTrump?: (suit: BelotSuit) => void;
  onPassTrump?: () => void;
}

export function TrumpSelectionDialog({
  canChooseTrump,
  canPassTrump,
  trumpTurnPlayerNumber,
  suitOrder,
  suits,
  onChooseTrump,
  onPassTrump,
}: TrumpSelectionDialogProps) {
  return (
    <section
      className="in-table-trump-controls match-choice trump-choice"
      aria-label="Odabir aduta"
    >
      <strong>
        {canChooseTrump
          ? canPassTrump
            ? "Odaberi adut"
            : "Zadnji si na redu. Odaberi adut."
          : `Čeka se odabir igrača ${trumpTurnPlayerNumber ?? ""}`}
      </strong>
      <div className="trump-buttons">
        {suitOrder.map((suit) => (
          <button
            type="button"
            className="trump-tile"
            key={suit}
            disabled={!canChooseTrump}
            aria-label={suits[suit].name}
            onClick={() => onChooseTrump?.(suit)}
          >
            <span className="trump-symbol">
              <img src={suits[suit].icon} alt="" draggable={false} />
            </span>
            <span>{suits[suit].name}</span>
          </button>
        ))}
      </div>
      {canPassTrump && (
        <button
          type="button"
          className="pass-trump-button"
          onClick={onPassTrump}
        >
          Dalje
        </button>
      )}
    </section>
  );
}
