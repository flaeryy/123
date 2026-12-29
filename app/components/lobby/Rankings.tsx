import { useEffect, useId, useRef, useState } from "react";
import Icon from "./Icon";

type Entry = { username: string; wins: number; avatarId: number };
type Results = { players: Entry[]; hasMore: boolean };
type Props = { username: string; open: boolean; setOpen: (open: boolean) => void };
type Period = "monthly" | "all";

function PeriodTabs({ period, onChange }: { period: Period; onChange: (value: Period) => void }) {
  const name = useId();
  return (
    <div className="rank-period" role="radiogroup" aria-label="Razdoblje rang-liste">
      {(["monthly", "all"] as const).map(value => (
        <label key={value}>
          <input type="radio" name={name} value={value}
            checked={period === value} onChange={() => onChange(value)} />
          <span>{value === "monthly" ? "Mjesečna" : "Ukupna"}</span>
        </label>
      ))}
    </div>
  );
}

export default function Rankings({ username, open, setOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [period, setPeriod] = useState<Period>("all");
  const [page, setPage] = useState(0);
  const [top, setTop] = useState<Entry[]>();
  const [current, setCurrent] = useState<Results>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  useEffect(() => {
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    const params = new URLSearchParams({ period, page: String(open ? page : 0) });
    if (!open) params.set("preview", "1");
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await fetch(`${api}/leaderboard?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result: Results = await response.json();
        if (controller.signal.aborted) return;
        if (!open || page === 0) setTop(result.players.slice(0, 5));
        if (open) setCurrent(result);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 30000);
      }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [period, page, open]);

  function changePage(next: number) {
    dialog.current?.scrollTo(0, 0);
    setCurrent(undefined);
    setFailed(false);
    setPage(next);
  }

  function changePeriod(next: Period) {
    setTop(undefined);
    setPeriod(next);
    changePage(0);
  }

  function list(players: Entry[] | undefined, offset = 0) {
    if (failed) return <p>Rang-lista trenutno nije dostupna.</p>;
    if (!players) return <p>Učitavanje…</p>;
    if (!players.length) return <p>{period === "monthly"
      ? "Ovaj mjesec još nema završenih mečeva."
      : "Prvi rezultati stižu nakon završenog meča."}</p>;
    return <ol start={offset + 1}>{players.map((player, index) => {
      const rank = offset + index + 1;
      return <li key={player.username} className={player.username === username ? "my-rank" : ""}>
        <span data-rank={rank}>{rank}</span>
        <img src={`/avatars/avatar-${String(player.avatarId).padStart(2, "0")}.png`} alt="" />
        <strong>{player.username}</strong><b>{player.wins}</b>
      </li>;
    })}</ol>;
  }

  return <section className="club-rank">
    <h2><Icon name="cup" />Top 5 igrača<small>Pobjede</small></h2>
    <PeriodTabs period={period} onChange={changePeriod} />
    {list(top)}
    <button className="all-ranks" onClick={() => setOpen(true)}>Prikaži top 100 →</button>
    <dialog ref={dialog} aria-label="Rang-lista" onClose={() => { setOpen(false); changePage(0); }}>
      <div className="rank-header">
        <h2><Icon name="cup" />Top 100<small>Pobjede</small>
          <button aria-label="Zatvori rang-listu" onClick={() => dialog.current?.close()}>×</button>
        </h2>
        <PeriodTabs period={period} onChange={changePeriod} />
      </div>
      {open && list(current?.players, page * 25)}
      {(page > 0 || current?.hasMore) && <footer>
        <button disabled={!page} onClick={() => changePage(page - 1)}>Prethodna</button>
        {page + 1}
        <button disabled={!current?.hasMore || page >= 3} onClick={() => changePage(page + 1)}>Sljedeća</button>
      </footer>}
    </dialog>
  </section>;
}
