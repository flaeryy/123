import { useEffect, useRef, useState } from "react";
import type { Room, User } from "../types/belot";
import type { AvailablePlayer } from "../components/lobby/WaitingRoom";

export function useRoomState(user: User | null) {
  const [availablePlayers, setAvailablePlayers] = useState<AvailablePlayer[]>(
    [],
  );
  const [roomInvite, setRoomInvite] = useState<{
    roomCode: string;
    hostName: string;
  } | null>(null);
  const [pendingInviteIds, setPendingInviteIds] = useState<number[]>([]);
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [minRating, setMinRating] = useState("0");
  const [initialRoomUserId, setInitialRoomUserId] = useState<number | null>(null);
  const initialRoomReady = !!user && initialRoomUserId === user.id;
  const autoJoinRoomCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) setInitialRoomUserId(null);
  }, [user]);

  return {
    availablePlayers,
    setAvailablePlayers,
    roomInvite,
    setRoomInvite,
    pendingInviteIds,
    setPendingInviteIds,
    currentRoom,
    setCurrentRoom,
    roomCode,
    setRoomCode,
    isPublic,
    setIsPublic,
    minRating,
    setMinRating,
    initialRoomReady,
    setInitialRoomUserId,
    autoJoinRoomCodeRef,
  };
}
