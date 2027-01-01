import { randomInt } from "node:crypto";

export type Player = {
  id: string;
  userId: number;
  username: string;
  isHost: boolean;
  isReady: boolean;
  rating: number;
  avatarId: number;
  seat: 1 | 2 | 3 | 4;
};

export type Room = {
  code: string;
  players: Player[];
  maxPlayers: 4;
  status: "waiting" | "playing";
  createdAt: Date;
  isPublic: boolean;
  minRating: number;
  turnDuration: 15 | 30 | 45;
  gameType: "prolaz" | "dosta";
  targetScore: 201 | 501 | 701 | 1001;
};

const ROOM_CHARACTERS = "0123456789";

export const pendingUsernameChanges = new Set<number>();

class RoomManager {
  private rooms = new Map<string, Room>();
  private userRooms = new Map<number, Room>();
  private playerRooms = new Map<string, string>();

  private generateRoomCode(): string {
    let code: string;

    do {
      code = Array.from(
        { length: 4 },
        () => ROOM_CHARACTERS[randomInt(ROOM_CHARACTERS.length)],
      ).join("");
    } while (this.rooms.has(code));

    return code;
  }

  // Provjerava nalazi li se korisnički račun već u sobi
  private isUserInRoom(userId: number): boolean {
    return this.userRooms.has(userId);
  }

  // Stvaranje nove sobe
  createRoom(
    socketId: string,
    userId: number,
    username: string,
    isPublic = true,
    minRating = 1,
    rating = 1,
    turnDuration: 15 | 30 | 45 = 30,
    gameType: "prolaz" | "dosta" = "prolaz",
    targetScore: 201 | 501 | 701 | 1001 = 1001,
    avatarId = 1,
  ): Room {
    if (pendingUsernameChanges.has(userId)) throw new Error("Pričekaj završetak promjene nadimka.");
    if (this.playerRooms.has(socketId)) {
      throw new Error("Već si u sobi.");
    }

    if (this.isUserInRoom(userId)) {
      throw new Error("Već sudjeluješ u jednoj partiji.");
    }

    const cleanUsername = username.trim();

    if (!cleanUsername || cleanUsername.length > 30) {
      throw new Error("Korisničko ime mora imati između 1 i 30 znakova.");
    }

    if (!Number.isInteger(minRating) || minRating < 1 || minRating > 10) {
      throw new Error("Minimalni rejting mora biti između 1 i 10.");
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      throw new Error("Rejting mora biti između 1 i 10.");
    }

    const code = this.generateRoomCode();

    const room: Room = {
      code,
      players: [
        {
          id: socketId,
          userId,
          username: cleanUsername,
          isHost: true,
          isReady: false,
          rating,
          avatarId,
          seat: 1,
        },
      ],
      maxPlayers: 4,
      status: "waiting",
      createdAt: new Date(),
      isPublic,
      minRating,
      turnDuration,
      gameType,
      targetScore,
    };

    this.rooms.set(code, room);
    this.playerRooms.set(socketId, code);
    this.userRooms.set(userId, room);

    return room;
  }

  // Pridruživanje postojećoj sobi
  joinRoom(
    socketId: string,
    userId: number,
    username: string,
    roomCode: string,
    rating: number,
    avatarId = 1,
  ): Room {
    if (pendingUsernameChanges.has(userId)) throw new Error("Pričekaj završetak promjene nadimka.");
    if (this.playerRooms.has(socketId)) {
      throw new Error("Već si u jednoj sobi.");
    }

    if (this.isUserInRoom(userId)) {
      throw new Error("Već sudjeluješ u jednoj partiji.");
    }

    const cleanUsername = username.trim();

    if (!cleanUsername || cleanUsername.length > 30) {
      throw new Error("Korisničko ime mora imati između 1 i 30 znakova.");
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      throw new Error("Rejting mora biti između 1 i 10.");
    }

    const code = roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);

    if (!room) {
      throw new Error("Soba ne postoji.");
    }

    if (room.status !== "waiting") {
      throw new Error("Partija je već započela.");
    }

    if (room.players.length >= room.maxPlayers) {
      throw new Error("Soba je puna.");
    }

    if (rating < room.minRating) {
      throw new Error("Tvoj rejting je prenizak za ulazak u ovu sobu.");
    }

    const occupiedSeats = new Set(room.players.map((player) => player.seat));

    // Prvo popuni ekipu MI (1 i 3), zatim VI (2 i 4).
    const freeSeat = ([1, 3, 2, 4] as const).find(
      (seat) => !occupiedSeats.has(seat),
    );

    if (!freeSeat) {
      throw new Error("Nema slobodnih mjesta.");
    }

    const player: Player = {
      id: socketId,
      userId,
      username: cleanUsername,
      isHost: false,
      isReady: false,
      rating,
      avatarId,
      seat: freeSeat,
    };

    room.players.push(player);
    this.resetReady(room);
    this.playerRooms.set(socketId, code);
    this.userRooms.set(userId, room);

    return room;
  }

  // Uklanjanje igrača iz sobe
  leaveRoom(socketId: string): Room | null {
    const roomCode = this.playerRooms.get(socketId);

    if (!roomCode) {
      return null;
    }

    const room = this.rooms.get(roomCode);

    this.playerRooms.delete(socketId);

    if (!room) {
      return null;
    }

    const departing = room.players.find(player => player.id === socketId);
    if (departing) this.userRooms.delete(departing.userId);
    const departingSeat = departing?.seat;
    room.players = room.players.filter((player) => player.id !== socketId);
    this.resetReady(room);

    if (room.players.length === 0) {
      this.rooms.delete(roomCode);
      return null;
    }

    if (!room.players.some((player) => player.isHost)) {
      // Partner sjedi nasuprot domaćinu (1–3 ili 2–4), čak i nakon zamjene mjesta.
      const partner = room.players.find(player =>
        departingSeat !== undefined && Math.abs(player.seat - departingSeat) === 2,
      );
      const nextHost = partner ?? room.players[0];
      nextHost.isHost = true;
    }

    return room;
  }

  // Zatvaranje sobe uklanja sve clanove i njihove socket veze iz evidencije.
  closeRoom(roomCode: string): Room | null {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    for (const player of room.players) {
      this.playerRooms.delete(player.id);
      this.userRooms.delete(player.userId);
    }
    this.rooms.delete(room.code);
    return room;
  }

  // Dohvaćanje sobe prema kodu
  getRoom(roomCode: string): Room | undefined {
    return this.rooms.get(roomCode.trim().toUpperCase());
  }

  getUserRoom(userId: number): Room | undefined {
    return this.userRooms.get(userId);
  }

  // Ponovno poveži postojeće mjesto s novom autentificiranom vezom.
  reconnectPlayer(userId: number, oldSocketId: string, newSocketId: string): Room | undefined {
    const room = this.getPlayerRoom(oldSocketId);
    const player = room?.players.find(p => p.userId === userId && p.id === oldSocketId);
    if (!room || !player || this.playerRooms.has(newSocketId)) return undefined;
    player.id = newSocketId;
    this.playerRooms.delete(oldSocketId);
    this.playerRooms.set(newSocketId, room.code);
    return room;
  }

  returnToLobby(roomCode: string): Room | undefined {
    const room = this.getRoom(roomCode);

    if (room) {
      room.status = "waiting";
      room.createdAt = new Date();
      this.resetReady(room);
    }

    return room;
  }

  // Dohvaćanje sobe u kojoj se nalazi određena veza
  getPlayerRoom(socketId: string): Room | undefined {
    const roomCode = this.playerRooms.get(socketId);

    if (!roomCode) {
      return undefined;
    }

    return this.rooms.get(roomCode);
  }

  swapPlayers(
    hostSocketId: string,
    firstIndex: number,
    secondIndex: number,
  ): Room {
    const room = this.getPlayerRoom(hostSocketId);

    if (!room || room.status !== "waiting") {
      throw new Error("Soba nije dostupna za promjenu mjesta.");
    }

    const host = room.players.find((player) => player.id === hostSocketId);

    if (!host?.isHost) {
      throw new Error("Samo domaćin može mijenjati mjesta.");
    }

    // Zadržavamo indekse 0–3 zbog postojećeg socket događaja.
    const firstSeat = firstIndex + 1;
    const secondSeat = secondIndex + 1;

    if (
      !Number.isInteger(firstIndex) ||
      !Number.isInteger(secondIndex) ||
      firstSeat < 1 ||
      firstSeat > 4 ||
      secondSeat < 1 ||
      secondSeat > 4 ||
      firstSeat === secondSeat
    ) {
      throw new Error("Neispravna mjesta igrača.");
    }

    const firstPlayer = room.players.find(
      (player) => player.seat === firstSeat,
    );

    const secondPlayer = room.players.find(
      (player) => player.seat === secondSeat,
    );

    if (!firstPlayer || !secondPlayer) {
      throw new Error("Oba mjesta moraju biti zauzeta.");
    }

    firstPlayer.seat = secondSeat as 1 | 2 | 3 | 4;
    secondPlayer.seat = firstSeat as 1 | 2 | 3 | 4;

    room.players.sort((a, b) => a.seat - b.seat);

    return room;
  }

  resetReady(room: Room): void {
    for (const player of room.players) player.isReady = false;
  }

  setReady(socketId: string, ready: boolean): Room {
    const room = this.getPlayerRoom(socketId);
    if (!room || room.status !== "waiting") {
      throw new Error("Spremnost možeš mijenjati samo u čekaonici.");
    }
    const player = room.players.find(p => p.id === socketId);
    if (!player) throw new Error("Nisi u sobi.");
    player.isReady = ready;
    return room;
  }

  // Pokretanje partije
  startGame(socketId: string): Room {
    const room = this.getPlayerRoom(socketId);

    if (!room) {
      throw new Error("Nisi u sobi.");
    }

    const player = room.players.find((item) => item.id === socketId);

    if (!player?.isHost) {
      throw new Error("Samo domaćin može pokrenuti partiju.");
    }

    if (room.status !== "waiting") {
      throw new Error("Partija je već pokrenuta.");
    }

    if (room.players.length !== 4) {
      throw new Error("Za pokretanje partije potrebna su četiri igrača.");
    }

    room.players.sort((a, b) => a.seat - b.seat);
    if (!room.players.every(player => player.isReady)) {
      throw new Error("Sva četiri igrača moraju biti spremna.");
    }
    room.status = "playing";

    return room;
  }

  quickRoom(rating: number, pending: ReadonlySet<string>): Room | undefined {
    return Array.from(this.rooms.values())
      .filter(room => room.isPublic && room.status === "waiting" &&
        room.players.length < room.maxPlayers && room.minRating <= rating && !pending.has(room.code))
      .sort((a, b) => b.players.length - a.players.length || a.createdAt.getTime() - b.createdAt.getTime())[0];
  }

  listActiveGames() {
    return Array.from(this.rooms.values())
      .filter((room) => room.status === "playing")
      .flatMap((room) => {
        const host = room.players.find((player) => player.isHost);
        return host ? [{
          hostName: host.username,
          teams: room.isPublic ? [1, 2].map(seat =>
            room.players.filter(player => player.seat % 2 === seat % 2)
              .map(player => player.username).join(" i ")
          ) : undefined,
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
        }] : [];
      });
  }

  // Sve slobodne sobe su vidljive, ali kod privatne sobe ostaje tajan.
  listPublicRooms(): Room[] {
    return Array.from(this.rooms.values())
      .filter((room) => room.status === "waiting" && room.players.length < room.maxPlayers)
      .map((room) => room.isPublic ? room : { ...room, code: "****" });
  }
}

export const roomManager = new RoomManager();
