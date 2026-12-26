import type { ActiveGame } from "../../types/belot";
import "./ActiveGames.css";

export default function ActiveGames({ games }: { games: ActiveGame[] }) {
  return (
    <section className="active-games" aria-label="Igre u tijeku">
      <div className="active-games-heading">
        <h2>Igre u tijeku</h2>
        <span>{games.length}</span>
      </div>
      {games.length === 0 ? (
        <p className="active-games-empty">Trenutno nema igara u tijeku.</p>
      ) : (
        <ul className="active-games-list">
          {games.map((game) => game.teams ? (
            <li className="club-duel" key={game.hostName}>
              <span>{game.teams[0]}</span><b>VS</b><span>{game.teams[1]}</span>
            </li>
          ) : (
            <li key={game.hostName} className="active-games-row">
              <strong title={game.hostName}>{game.hostName}</strong>
              <span className="active-games-count">{game.playerCount}/{game.maxPlayers}</span>
              <span className="active-games-players" aria-hidden="true">
                {Array.from({ length: game.maxPlayers }, (_, index) => (
                  <span key={index} className={index < game.playerCount ? "active-games-player occupied" : "active-games-player"}>
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="8" r="3.5" />
                      <path d="M5 19v-2a7 7 0 0 1 14 0v2z" />
                    </svg>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
