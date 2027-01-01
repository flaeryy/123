import { getRoomCodeFromPath } from "../utils/roomRoute";
import { useEffect, type RefObject, type Dispatch, type SetStateAction } from "react";
import type { Socket } from "socket.io-client";
import type { useRouter } from "next/navigation";
import type { User, Room, RoomInvite, RoomResponse, ClientGameState } from "../types/belot";
import type { AvailablePlayer } from "../components/lobby/WaitingRoom";
import type { BelotCard } from "../components/game/GameTable";

type Options = {
  user: User | null;
  setInitialRoomUserId: (value: number | null) => void;
  socketRef: RefObject<Socket | null>;
  router: ReturnType<typeof useRouter>;
  registerChatListeners: (socket: Socket) => () => void;
  clearChat: () => void;
  setError: (value: string) => void;
  setMessage: (value: string) => void;
  setAvailablePlayers: (value: AvailablePlayer[]) => void;
  setPublicRooms: (value: Room[]) => void;
  updateLocalUsername: (username: string) => void;
  setCurrentRoom: (value: Room | null) => void;
  setTurnTimeout: (value: { message: string; own: boolean } | null) => void;
  setGameState: (value: ClientGameState | null) => void;
  setGameStarted: (value: boolean) => void;
  autoJoinRoomCodeRef: RefObject<string | null>;
  setTrickCollectWinner: (value: number | null) => void;
  setRoomInvite: (value: RoomInvite | null) => void;
  setPendingInviteIds: Dispatch<SetStateAction<number[]>>;
  setPendingBelaCard: (value: BelotCard | null) => void;
};

export function useSocketEvents({
  user,
  setInitialRoomUserId,
  socketRef,
  router,
  registerChatListeners,
  clearChat,
  setError,
  setMessage,
  setAvailablePlayers,
  setPublicRooms,
  updateLocalUsername,
  setCurrentRoom,
  setTurnTimeout,
  setGameState,
  setGameStarted,
  autoJoinRoomCodeRef,
  setTrickCollectWinner,
  setRoomInvite,
  setPendingInviteIds,
  setPendingBelaCard,
}: Options) {
  useEffect(() => {
    const socket = socketRef.current;

    if (!user || !socket) {
      return;
    }

    // Registracija listenera za chat.
    const cleanupChatListeners = registerChatListeners(socket);

    // Uspješno povezivanje.
    function handleConnect() {
      setError("");
      const connectedId = socket!.id;
      socket!.emit("get_initial_room_state", (response: {
        room: Room | null;
        gameState: ClientGameState | null;
      }) => {
        if (!socket!.connected || socket!.id !== connectedId) return;
        setCurrentRoom(response.room);
        if (response.gameState) {
          handleGameState(response.gameState);
        } else {
          setGameState(null);
          setGameStarted(false);
        }
        setInitialRoomUserId(user!.id);
      });

      socket!.emit(
        "get_available_players",
        (response: { success: boolean; players?: AvailablePlayer[] }) => {
          if (response.success) setAvailablePlayers(response.players ?? []);
        },
      );
      socket!.emit("get_public_rooms", (response: RoomResponse) => {
        if (response.success && response.rooms) {
          setPublicRooms(response.rooms);
        }
      });
    }

    // Greška prilikom povezivanja.
    function handleConnectError(err: Error) {
      setError(err.message || "Povezivanje s poslužiteljem nije uspjelo.");
    }

    // Ažuriranje javnih soba.
    function handlePublicRoomsUpdated(rooms: Room[]) {
      setPublicRooms(rooms);
    }

    function handleUsernameUpdated(data: { username: string }) {
      updateLocalUsername(data.username);
    }

    // Ažuriranje trenutne sobe.
    function handleRoomUpdated(room: Room) {
      setCurrentRoom(room);
    }

    // Dok router mijenja URL, stara ruta ne smije ponovno pokrenuti join_room.
    function skipClosedRoom() {
      const code = getRoomCodeFromPath(window.location.pathname);
      if (code) autoJoinRoomCodeRef.current = code;
    }

    // Soba je zatvorena.
    function handleRoomClosed(data?: { message?: string }) {
      skipClosedRoom();
      setTurnTimeout(null);
      setCurrentRoom(null);
      setGameState(null);
      setGameStarted(false);
      clearChat();
      setMessage(data?.message ?? "Soba je zatvorena.");
      router.replace("/lobby");
    }

    // Igrač je izbačen iz sobe.
    function handlePlayerKicked(data: { message: string }) {
      skipClosedRoom();

      setCurrentRoom(null);
      setGameState(null);
      setGameStarted(false);
      clearChat();
      setError("");
      setMessage(data.message);
      router.replace("/lobby");
    }

    // Zavrsen mec: rezultat se prikazuje prije povratka u lobby.
    function handleMatchFinished(data: {
      winnerTeam: 1 | 2;
      team1Score: number;
      team2Score: number;
      belot?: boolean;
      belotPlayerName?: string;
      room?: Room;
    }) {
      setGameStarted(false);
      setGameState(null);
      setCurrentRoom(data.room ?? null);
      setTrickCollectWinner(null);
      setPendingBelaCard(null);
      setTurnTimeout(null);
      if (!data.room) clearChat();
      setError("");
      setMessage(
        data.belot
          ? `BELOT! ${data.belotPlayerName ?? "Igrač"} je pozvao belot. Pobjednik je ekipa ${data.winnerTeam}.`
          : `Pobjednik je ekipa ${data.winnerTeam === 1 ? "1 (igraci 1 i 3)" : "2 (igraci 2 i 4)"}! Rezultat: ${data.team1Score} : ${data.team2Score}.`,
      );
      router.replace(data.room ? `/room/${data.room.code}` : "/lobby");
    }

    // Partija je prekinuta.
    function handleGameAborted(data: { room: Room; message: string; reason?: "timeout" | "leave" }) {
      setPendingBelaCard(null);
      setTrickCollectWinner(null);
      setCurrentRoom(data.room);
      setError("");
      if (data.reason === "timeout") {
        // Keep the table visible while GameScreen shows the interruption notice.
        setMessage("");
        setTurnTimeout({ message: data.message, own: false });
        return;
      }
      setTurnTimeout(null);
      setGameState(null);
      setGameStarted(false);
      setMessage(data.message);
      router.replace(`/room/${data.room.code}`);
    }

    // Početak partije.
    function handleGameStarted(state: ClientGameState) {
      setTurnTimeout(null);
      setGameState(
        state.serverTime === undefined
          ? state
          : {
              ...state,
              turnDeadline:
                state.turnDeadline == null
                  ? null
                  : Date.now() + state.turnDeadline - state.serverTime,
            },
      );
      setGameStarted(true);
    }

    // Ažuriranje stanja partije.
    function handleGameState(state: ClientGameState) {
      if (state.currentTrick.length !== 4) setTrickCollectWinner(null);
      setGameState(
        state.serverTime === undefined
          ? state
          : {
              ...state,
              turnDeadline:
                state.turnDeadline == null
                  ? null
                  : Date.now() + state.turnDeadline - state.serverTime,
            },
      );
      setGameStarted(true);
    }

    function handleTrickCollect(data: { winnerPlayerNumber: number }) {
      setTrickCollectWinner(data.winnerPlayerNumber);
    }

    function handleAvailablePlayers(players: AvailablePlayer[]) {
      setAvailablePlayers(players);
    }
    function handleRoomInvite(invite: RoomInvite) {
      setRoomInvite(invite);
    }
    function handleInviteStatus(data: {
      targetUserId: number;
      status: string;
    }) {
      setPendingInviteIds((ids) =>
        ids.filter((id) => id !== data.targetUserId),
      );
      if (data.status === "declined") setMessage("Igrač je odbio pozivnicu.");
      if (data.status === "expired") setMessage("Pozivnica je istekla.");
    }

    // Registracija svih Socket.IO događaja.
    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("public_rooms_updated", handlePublicRoomsUpdated);
    socket.on("available_players_updated", handleAvailablePlayers);
    socket.on("room_invite", handleRoomInvite);
    socket.on("room_invite_status", handleInviteStatus);
    socket.on("room_updated", handleRoomUpdated);
    socket.on("username_updated", handleUsernameUpdated);
    function handleTurnTimeout(data: { message: string; socketId: string }) {
      skipClosedRoom();
      setPendingBelaCard(null);
      setTurnTimeout({
        message: data.message,
        own: data.socketId === socket?.id,
      });
    }
    function handleTurnTimeoutClosed() {
      setCurrentRoom(null);
      clearChat();
    }
    socket.on("turn_timeout", handleTurnTimeout);
    socket.on("turn_timeout_closed", handleTurnTimeoutClosed);
    socket.on("room_closed", handleRoomClosed);
    socket.on("player_kicked", handlePlayerKicked);
    socket.on("game_aborted", handleGameAborted);
    socket.on("game_started", handleGameStarted);
    socket.on("game_state", handleGameState);
    socket.on("match_finished", handleMatchFinished);
    socket.on("trick_collect", handleTrickCollect);

    // Vezu pokrećemo tek nakon registracije svih listenera.
    socket.connect();

    // Uklanjanje listenera.
    return () => {
      cleanupChatListeners();

      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("public_rooms_updated", handlePublicRoomsUpdated);
      socket.off("available_players_updated", handleAvailablePlayers);
      socket.off("room_invite", handleRoomInvite);
      socket.off("room_invite_status", handleInviteStatus);
      socket.off("room_updated", handleRoomUpdated);
      socket.off("username_updated", handleUsernameUpdated);
      socket.off("turn_timeout", handleTurnTimeout);
      socket.off("turn_timeout_closed", handleTurnTimeoutClosed);
      socket.off("room_closed", handleRoomClosed);
      socket.off("player_kicked", handlePlayerKicked);
      socket.off("game_aborted", handleGameAborted);
      socket.off("game_started", handleGameStarted);
      socket.off("game_state", handleGameState);
      socket.off("match_finished", handleMatchFinished);
      socket.off("trick_collect", handleTrickCollect);
    };
  }, [user, router, registerChatListeners, clearChat]);
}
