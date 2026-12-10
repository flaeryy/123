import { getRoomCodeFromPath } from "../utils/roomRoute";
import { useEffect, type Dispatch, type SetStateAction, type RefObject } from "react";
import type { useRouter } from "next/navigation";
import type { Socket } from "socket.io-client";
import type { Room, RoomResponse, User } from "../types/belot";

type RoomNavigationOptions = {
  pathname: string;
  router: ReturnType<typeof useRouter>;
  user: User | null;
  currentRoom: Room | null;
  socketRef: RefObject<Socket | null>;
  socketConnected: boolean;
  initialRoomReady: boolean;
  autoJoinRoomCodeRef: RefObject<string | null>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string>>;
  setCurrentRoom: Dispatch<SetStateAction<Room | null>>;
};

export function useRoomNavigation({
  pathname,
  router,
  user,
  currentRoom,
  socketRef,
  socketConnected,
  initialRoomReady,
  autoJoinRoomCodeRef,
  setLoading,
  setError,
  setCurrentRoom,
}: RoomNavigationOptions) {
  useEffect(() => {
    if (
      !user &&
      sessionStorage.getItem("belot_session") &&
      sessionStorage.getItem("belot_user")
    ) {
      return;
    }

    if (pathname === "/") {
      return;
    }
    if (!user) {
      if (pathname !== "/login" && pathname !== "/") {
        router.replace("/login");
      }
      return;
    }

    if (pathname === "/login") {
      router.replace(currentRoom ? `/room/${currentRoom.code}` : "/lobby");
      return;
    }

    if (currentRoom && pathname === "/lobby") {
      router.replace(`/room/${currentRoom.code}`);
      return;
    }

    const roomRouteMatch = getRoomCodeFromPath(pathname);

    if (
      roomRouteMatch &&
      currentRoom &&
      currentRoom.code !== roomRouteMatch
    ) {
      router.replace(`/room/${currentRoom.code}`);
    }
  }, [pathname, user, currentRoom, router]);

  useEffect(() => {
    if (!pathname.startsWith("/room/")) {
      autoJoinRoomCodeRef.current = null;
    }

    const roomRouteMatch = getRoomCodeFromPath(pathname);
    const roomCodeFromRoute = roomRouteMatch;
    const socket = socketRef.current;

    if (
      !roomCodeFromRoute ||
      !user ||
      !socketConnected ||
      !initialRoomReady ||
      !socket ||
      currentRoom ||
      autoJoinRoomCodeRef.current === roomCodeFromRoute
    ) {
      return;
    }

    autoJoinRoomCodeRef.current = roomCodeFromRoute;
    setLoading(true);
    socket.emit(
      "join_room",
      { roomCode: roomCodeFromRoute },
      (response: RoomResponse) => {
        setLoading(false);

        if (!response.success || !response.room) {
          setError(response.message ?? "Ulazak u sobu nije uspio.");
          router.replace("/lobby");
          return;
        }

        setCurrentRoom(response.room);
        setError("");
      },
    );
  }, [pathname, user, socketConnected, initialRoomReady, currentRoom, router, socketRef, autoJoinRoomCodeRef, setLoading, setError, setCurrentRoom]);
}
