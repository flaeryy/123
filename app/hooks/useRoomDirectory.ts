import { useEffect, useState } from "react";
import type { ActiveGame, Room, RoomResponse } from "../types/belot";

const REFRESH_INTERVAL_MS = 5000;

export function useRoomDirectory(pathname: string, apiUrl: string) {
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [publicRooms, setPublicRooms] = useState<Room[]>([]);
  const [activeGames, setActiveGames] = useState<ActiveGame[]>([]);

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/login" && pathname !== "/lobby") return;

    const controller = new AbortController();
    let fetching = false;

    async function refresh() {
      if (document.hidden || fetching || controller.signal.aborted) return;
      fetching = true;

      try {
        const response = await fetch(`${apiUrl}/rooms/public${pathname === "/lobby" ? "?summary=1" : ""}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Dohvat soba nije uspio.");

        const data: RoomResponse = await response.json();
        if (controller.signal.aborted || !data.success) return;

        // U lobbyju postojeća Socket.IO logika upravlja slobodnim sobama.
        if (data.rooms && pathname !== "/lobby") setPublicRooms(data.rooms);
        setOnlineCount(data.onlineCount ?? null);
        const nextGames = data.activeGames ?? [];
        setActiveGames((previous) =>
          previous.length === nextGames.length &&
          previous.every((game, index) =>
            game.teams?.[0] === nextGames[index].teams?.[0] &&
            game.teams?.[1] === nextGames[index].teams?.[1] &&
            game.hostName === nextGames[index].hostName &&
            game.playerCount === nextGames[index].playerCount &&
            game.maxPlayers === nextGames[index].maxPlayers,
          ) ? previous : nextGames,
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Greška pri dohvatu javnih soba:", error);
        }
      } finally {
        fetching = false;
      }
    }

    document.addEventListener("visibilitychange", refresh);
    void refresh();
    const interval = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);

    return () => {
      document.removeEventListener("visibilitychange", refresh);
      controller.abort();
      window.clearInterval(interval);
    };
  }, [pathname, apiUrl]);

  return { onlineCount, publicRooms, setPublicRooms, activeGames };
}
