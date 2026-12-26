import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

type Entry = { username: string; wins: number; avatarId: number };
type Results = { players: Entry[]; hasMore: boolean };
type Props = { username: string; open: boolean; setOpen: (open: boolean) => void };

export default function Rankings({ username, open, setOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const [top, setTop] = useState<Results>();
  const [more, setMore] = useState<Results>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  useEffect(() => {
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    async function refresh() {
      try {
        const response = await fetch(`${api}/leaderboard?page=${page}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result: Results = await response.json();
        if (controller.signal.aborted) return;
        if (page === 0) setTop(result);
        else setMore(result);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [page]);

  function changePage(next: number) {
    setMore(undefined);
    setFailed(false);
    setPage(next);
  }

  function list(result: Results | undefined, full = false) {
    if (failed && (full || !page)) return <p>Rang-lista trenutno nije dostupna.</p>;
    if (!result) return <p>Učitavanje…</p>;
    if (!result.players.length) return <p>Prvi rezultati stižu nakon završenog meča.</p>;
    return <ol>{result.players.slice(0, full ? 25 : 5).map((player, index) => {
      const rank = (full ? page * 25 : 0) + index + 1;
      return <li key={player.username} className={player.username === username ? "my-rank" : ""}>
        <span data-rank={rank}>{rank}</span>
        <img src={`/avatars/avatar-${String(player.avatarId).padStart(2, "0")}.png`} alt="" />
        <strong>{player.username}</strong><b>{player.wins}</b>
      </li>;
    })}</ol>;
  }

  const current = page ? more : top;
  return <section className="club-rank">
    <h2><Icon name="cup" />Top 5 igrača<small>Pobjede</small></h2>
    {list(top)}
    <button className="all-ranks" onClick={() => setOpen(true)}>Cijela rang-lista →</button>
    <dialog ref={dialog} aria-label="Rang-lista" onClose={() => { setOpen(false); changePage(0); }}>
      <h2><Icon name="cup" />Rang-lista<small>Pobjede</small>
        <button aria-label="Zatvori rang-listu" onClick={() => dialog.current?.close()}>×</button>
      </h2>
      {list(current, true)}
      {(page > 0 || current?.hasMore) && <footer>
        <button disabled={!page} onClick={() => changePage(page - 1)}>Prethodna</button>
        {page + 1}
        <button disabled={!current?.hasMore} onClick={() => changePage(page + 1)}>Sljedeća</button>
      </footer>}
    </dialog>
  </section>;
}
