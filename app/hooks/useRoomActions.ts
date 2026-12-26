import type { RefObject, Dispatch, SetStateAction } from "react";
import type { Socket } from "socket.io-client";
import type { ClientGameState, Room, RoomResponse } from "../types/belot";

import type { useRouter } from "next/navigation";

type Options = {
  socketRef: RefObject<Socket | null>;
  router: ReturnType<typeof useRouter>;
  currentRoom: Room | null;
  roomCode: string;
  isPublic: boolean;
  minRating: string;
  autoJoinRoomCodeRef: RefObject<string | null>;
  setLoading: (value: boolean) => void;
  setError: (value: string) => void;
  setMessage: (value: string) => void;
  setCurrentRoom: (value: Room | null) => void;
  setGameState: (value: ClientGameState | null) => void;
  setGameStarted: (value: boolean) => void;
  setRoomCode: (value: string) => void;
  setPendingInviteIds: Dispatch<SetStateAction<number[]>>;
  clearChat: () => void;
  roomInvite: { roomCode: string; hostName: string } | null;
  setRoomInvite: (value: { roomCode: string; hostName: string } | null) => void;
};

export function useRoomActions({ socketRef, router, currentRoom, roomCode, isPublic, minRating, autoJoinRoomCodeRef, setLoading, setError, setMessage, setCurrentRoom, setGameState, setGameStarted, setRoomCode, setPendingInviteIds, clearChat, roomInvite, setRoomInvite }: Options) {
  function createRoom(settings: {
    turnDuration: 15 | 30 | 45;
    gameType: "prolaz" | "dosta";
    targetScore: 201 | 501 | 701 | 1001;
  }) {
    const socket = socketRef.current;

    if (!socket?.connected) {
      setError("Nisi povezan s poslužiteljem.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    socket.emit(
      "create_room",
      {
        isPublic,
        minRating: Number(minRating),
        ...settings,
      },
      (response: RoomResponse) => {
        setLoading(false);

        if (!response.success || !response.room) {
          setError(response.message ?? "Stvaranje sobe nije uspjelo.");
          return;
        }

        setCurrentRoom(response.room);
        setGameState(null);
        setGameStarted(false);
        setMessage("Soba je uspješno stvorena.");
        router.push(`/room/${response.room.code}`);
      },
    );
  }

  function quickPlay() {
    const socket = socketRef.current;
    if (!socket?.connected || currentRoom) return;
    setLoading(true);
    setError("");
    setMessage("");
    socket.timeout(15000).emit("quick_play", (error: Error | null, response?: RoomResponse) => {
      setLoading(false);
      if (error || !response?.success || !response.room) {
        setError(response?.message ?? "Nije moguće pronaći partiju. Pokušaj ponovno.");
        return;
      }
      setCurrentRoom(response.room);
      setGameState(null);
      setGameStarted(false);
      setRoomCode("");
      router.push(`/room/${response.room.code}`);
    });
  }

  function invitePlayer(targetUserId: number) {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    setPendingInviteIds((ids) =>
      ids.includes(targetUserId) ? ids : [...ids, targetUserId],
    );
    socket.emit(
      "invite_room_player",
      { targetUserId },
      (response: { success: boolean; message?: string }) => {
        if (response.success) setMessage("Pozivnica je poslana.");
        else {
          setPendingInviteIds((ids) => ids.filter((id) => id !== targetUserId));
          setError(response.message ?? "Slanje pozivnice nije uspjelo.");
        }
      },
    );
  }

  function joinRoom(code?: string) {
    const socket = socketRef.current;
    const cleanCode = (code ?? roomCode).trim().toUpperCase();

    if (!socket?.connected) {
      setError("Nisi povezan s poslužiteljem.");
      return;
    }

    if (!cleanCode) {
      setError("Unesi šifru sobe.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    socket.emit(
      "join_room",
      { roomCode: cleanCode },
      (response: RoomResponse) => {
        setLoading(false);

        if (!response.success || !response.room) {
          setError(response.message ?? "Ulazak u sobu nije uspio.");
          return;
        }

        setCurrentRoom(response.room);
        setGameState(null);
        setGameStarted(false);
        setRoomCode("");
        router.push(`/room/${response.room.code}`);
      },
    );
  }

  function leaveRoom() {
    const socket = socketRef.current;

    if (!socket?.connected) {
      setError("Nisi povezan s poslužiteljem.");
      return;
    }

    setLoading(true);
    setError("");

    socket.emit("leave_room", (response: RoomResponse) => {
      setLoading(false);

      if (!response.success) {
        setError(response.message ?? "Napuštanje sobe nije uspjelo.");
        return;
      }

      if (currentRoom) {
        autoJoinRoomCodeRef.current = currentRoom.code;
      }

      setCurrentRoom(null);
      setGameState(null);
      setGameStarted(false);
      clearChat();
      setMessage("Napustio si sobu.");
      router.push("/lobby");
    });
  }

  function kickRoomPlayer(playerSocketId: string) {
    const socket = socketRef.current;
    const target = currentRoom?.players.find(
      (player) => player.id === playerSocketId,
    );

    if (!socket?.connected || !currentRoom || !target) {
      setError("Igrača nije moguće ukloniti.");
      return;
    }

    if (
      !window.confirm(`Želiš li ukloniti igrača ${target.username} iz sobe?`)
    ) {
      return;
    }

    setLoading(true);
    setError("");

    socket
      .timeout(5000)
      .emit(
        "kick_player",
        { playerSocketId },
        (
          timeoutError: Error | null,
          response?: { success: boolean; message?: string },
        ) => {
          setLoading(false);

          if (timeoutError) {
            setError("Poslužitelj ne odgovara. Ponovno pokreni backend.");
            return;
          }

          if (!response?.success) {
            setError(response?.message ?? "Uklanjanje igrača nije uspjelo.");
            return;
          }

          setMessage(`${target.username} je uklonjen iz sobe.`);
        },
      );
  }

  function swapRoomPlayers(firstSeat: number, secondSeat: number) {
    const socket = socketRef.current;

    if (!socket?.connected || !currentRoom) {
      setError("Nisi povezan sa sobom.");
      return;
    }

    setLoading(true);
    setError("");

    socket
      .timeout(5000)
      .emit(
        "swap_players",
        { firstSeat, secondSeat },
        (
          timeoutError: Error | null,
          response?: { success: boolean; message?: string },
        ) => {
          setLoading(false);

          if (timeoutError) {
            setError("Poslužitelj ne odgovara.");
            return;
          }

          if (!response?.success) {
            setError(response?.message ?? "Promjena mjesta nije uspjela.");
            return;
          }

          setMessage("Mjesta igrača uspješno su zamijenjena.");
        },
      );
  }

  function updateRoomSettings(settings: Pick<Room, "isPublic" | "minRating" | "turnDuration" | "gameType" | "targetScore">, done: (success: boolean) => void) {
    const socket = socketRef.current;
    if (!socket?.connected) { setError("Nisi povezan s poslužiteljem."); done(false); return; }
    setLoading(true);
    setError("");
    socket.emit("update_room_settings", settings, (response: RoomResponse) => {
      setLoading(false);
      if (!response.success) setError(response.message ?? "Spremanje postavki nije uspjelo.");
      else if (response.room) setCurrentRoom(response.room);
      done(response.success);
    });
  }

  function setPlayerReady(ready: boolean) {
    const socket = socketRef.current;
    if (!socket?.connected) { setError("Nisi povezan s poslužiteljem."); return; }
    setLoading(true);
    setError("");
    socket.timeout(5000).emit("set_player_ready", { ready }, (timeoutError: Error | null, response?: RoomResponse) => {
      setLoading(false);
      if (timeoutError || !response?.success) setError(response?.message ?? "Poslužitelj ne odgovara.");
    });
  }

  function startGame() {
    const socket = socketRef.current;

    if (!socket?.connected) {
      setError("Nisi povezan s poslužiteljem.");
      return;
    }

    setLoading(true);
    setError("");

    socket.emit("start_game", (response: RoomResponse) => {
      setLoading(false);

      if (!response.success) {
        setError(response.message ?? "Pokretanje partije nije uspjelo.");
        return;
      }

      if (response.room) {
        setCurrentRoom(response.room);
      }

      // Prikaz partije pokreće događaj game_started s početnim stanjem.
    });
  }
  function respondToInvite(accepted: boolean) {
    if (!roomInvite) return;
    const code = roomInvite.roomCode;
    socketRef.current?.emit("respond_room_invite", { roomCode: code, accepted });
    setRoomInvite(null);
    if (accepted) joinRoom(code);
  }

  return { quickPlay, respondToInvite, createRoom, invitePlayer, joinRoom, leaveRoom, kickRoomPlayer, swapRoomPlayers, updateRoomSettings, setPlayerReady, startGame };
}
