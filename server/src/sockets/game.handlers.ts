import type { Server, Socket } from "socket.io";
import { db } from "../db/index.js";
import { games } from "../db/schema.js";
import { and, eq } from "drizzle-orm";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { getSessionUser } from "../auth/auth-service.js";
import { createGameState, passTrump, chooseTrump, playCard, createNextDeal, submitDeclarations, type GameState } from "../game/game-engine.js";
import type { TurnTimerManager } from "../game/turn-timer.js";
import type { Card, Suit } from "../game/cards.js";
import { getTrickWinner, getLegalCards } from "../game/rules.js";
import { finishMatchWithStats } from "../profile/profile-stats.js";
import { seedBelaTestHand } from "../game/dev-test-hand.js";

type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
type GameDependencies = {
  activeGames: Map<string, GameState>;
  turnTimers: TurnTimerManager;
  pendingTrickResolutions: Set<string>;
  pendingDeclarationReveals: Set<string>;
  pendingRoomOperations: Set<string>;
  stopTurnTimer: (roomCode: string) => void;
  syncTurnTimer: (state: GameState) => void;
  getPlayerGameView: (state: GameState, socketId: string) => unknown;
  roomWithIpWarnings: (room: Room) => Room;
  broadcastAvailablePlayers: () => void;
};

export function registerGameHandlers(io: Server, socket: Socket, authenticatedUser: AuthenticatedUser, deps: GameDependencies) {
  const { activeGames, turnTimers, pendingTrickResolutions, pendingDeclarationReveals,
    pendingRoomOperations, stopTurnTimer, syncTurnTimer, getPlayerGameView,
    roomWithIpWarnings, broadcastAvailablePlayers } = deps;

  // POMOĆNA FUNKCIJA: slanje privatnog prikaza partije svakom igraču.
  function broadcastGameState(state: GameState) {
    syncTurnTimer(state);
    for (const player of state.players) {
      io.to(player.socketId).emit(
        "game_state",
        getPlayerGameView(state, player.socketId),
      );
    }
  }

  // Završeni meč ostaje u povijesti, a igrači i socket članstvo u istoj sobi.
  function returnFinishedMatchToRoom(room: Room, state: GameState, belotPlayerName?: string) {
    if (state.matchWinnerTeam === null || activeGames.get(room.code) !== state) return;
    stopTurnTimer(room.code);
    activeGames.delete(room.code);
    const waitingRoom = roomManager.returnToLobby(room.code);
    if (!waitingRoom) return;
    io.to(room.code).emit("match_finished", {
      winnerTeam: state.matchWinnerTeam,
      team1Score: state.team1MatchScore,
      team2Score: state.team2MatchScore,
      room: roomWithIpWarnings(waitingRoom),
      ...(belotPlayerName ? { belot: true, belotPlayerName } : {}),
    });
    io.emit("public_rooms_updated", roomManager.listPublicRooms());
    broadcastAvailablePlayers();
  }

  // BIRANJE ADUTA
  socket.on("choose_trump", (data: { trumpSuit: Suit }, callback) => {
    try {
      const room = roomManager.getPlayerRoom(socket.id);

      if (!room) {
        throw new Error("Nisi u sobi.");
      }

      const gameState = activeGames.get(room.code);
        const turnDeadline = turnTimers.getDeadline(room.code);
        if (turnDeadline !== null && Date.now() >= turnDeadline) {
          throw new Error("Vrijeme za potez je isteklo.");
        }

      if (!gameState) {
        throw new Error("Partija nije pronađena.");
      }

      const player = gameState.players.find(
        (item) => item.socketId === socket.id,
      );

      if (!player) {
        throw new Error("Nisi dio ove partije.");
      }

      const updatedState = chooseTrump(
        gameState,
        player.playerNumber,
        data.trumpSuit,
      );

      activeGames.set(room.code, updatedState);

      broadcastGameState(updatedState);

      callback?.({
        success: true,
      });
    } catch (error) {
      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    }
  });

  socket.on(
    "submit_declarations",
    async (data: { cards?: unknown }, callback) => {
      let revealRoomCode: string | null = null;
      let belotRoomCode: string | null = null;

      try {
        const room = roomManager.getPlayerRoom(socket.id);

        if (!room) {
          throw new Error("Nisi u sobi.");
        }

        const gameState = activeGames.get(room.code);
        const turnDeadline = turnTimers.getDeadline(room.code);
        if (turnDeadline !== null && Date.now() >= turnDeadline) {
          throw new Error("Vrijeme za potez je isteklo.");
        }

        if (!gameState) {
          throw new Error("Partija nije pronađena.");
        }

        if (pendingDeclarationReveals.has(room.code)) {
          throw new Error("Pričekaj da se zvanje prikaže svim igračima.");
        }

        const player = gameState.players.find(
          (item) => item.socketId === socket.id,
        );

        if (!player) {
          throw new Error("Nisi dio ove partije.");
        }

        if (!data || (data.cards !== undefined && !Array.isArray(data.cards))) {
          throw new Error("Odabrane karte nisu ispravnog formata.");
        }

        const selectedCards = (data.cards ?? []) as Card[];

        console.log("ZAPRIMLJENO ZVANJE:", {
          phase: gameState.phase,
          roundNumber: gameState.roundNumber,
          playerNumber: player.playerNumber,
          declarationTurnPlayerNumber: gameState.declarationTurnPlayerNumber,
          completedDeclarationPlayers: gameState.completedDeclarationPlayers,
          selectedCards,
        });

        const updatedState = submitDeclarations(
          gameState,
          player.playerNumber,
          selectedCards,
        );

        // BELOT završava cijeli meč, bez čekanja ostalih zvanja ili štihova.
        if (updatedState.phase === "finished" && updatedState.belotDeclaration) {
          if (updatedState.matchWinnerTeam === null || updatedState.callingTeam === null) {
            throw new Error("Nedostaju podaci za završetak BELOT-a.");
          }
          if (pendingRoomOperations.has(room.code)) {
            throw new Error("Pričekaj završetak prethodne operacije.");
          }
          belotRoomCode = room.code;
          revealRoomCode = room.code;
          pendingRoomOperations.add(room.code);
          pendingDeclarationReveals.add(room.code);
          stopTurnTimer(room.code);

          // Rezultat i statistika spremaju se atomarno prije objave pobjede.
          await finishMatchWithStats({
            roomCode: room.code,
            winnerTeam: updatedState.matchWinnerTeam,
            team1Score: updatedState.team1MatchScore,
            team2Score: updatedState.team2MatchScore,
            callingTeam: updatedState.callingTeam,
            contractMade: null,
            declarationPoints: 0,
            team1Bela: 0,
            team2Bela: 0,
            finishReason: "belot",
            rematchRoom: { isPublic: room.isPublic, minRating: room.minRating },
          });

          activeGames.set(room.code, updatedState);
          broadcastGameState(updatedState);
          callback?.({ success: true, accepted: true, complete: true, belot: true });

          await new Promise<void>(resolve => setTimeout(resolve, 5000));
          returnFinishedMatchToRoom(room, updatedState, player.username);
          return;
        }

        // Nakon četvrte najave svi vide bodove još dvije sekunde,
        // bez otkrivanja karata zvanja ili mogućnosti odigravanja karte.
        if (updatedState.phase === "playing") {
          revealRoomCode = room.code;
          pendingDeclarationReveals.add(room.code);
          const announcementState: GameState = {
            ...updatedState,
            phase: "declarations",
            declarationTurnPlayerNumber: null,
            activeDeclarations: [],
            declarationResult: null,
            team1DeclaredPoints: gameState.team1DeclaredPoints,
            team2DeclaredPoints: gameState.team2DeclaredPoints,
          };
          activeGames.set(room.code, announcementState);
          broadcastGameState(announcementState);

          await new Promise<void>(resolve => setTimeout(resolve, 2000));
          if (activeGames.get(room.code) !== announcementState) {
            throw new Error("Partija je prekinuta tijekom najave zvanja.");
          }

          if (updatedState.activeDeclarations.length === 0) {
            pendingDeclarationReveals.delete(room.code);
            revealRoomCode = null;
          }
        }

        activeGames.set(room.code, updatedState);
        broadcastGameState(updatedState);

        if (updatedState.activeDeclarations.length > 0) {
          await new Promise((resolve) => setTimeout(resolve, 3000));

          if (activeGames.get(room.code) !== updatedState) {
            throw new Error("Partija je prekinuta tijekom prikaza zvanja.");
          }

          const clearedRevealState: GameState = {
            ...updatedState,
            activeDeclarations: [],
          };

          pendingDeclarationReveals.delete(room.code);
          revealRoomCode = null;
          activeGames.set(room.code, clearedRevealState);
          broadcastGameState(clearedRevealState);
        }

        callback?.({
          success: true,
          accepted: selectedCards.length > 0,
          complete: updatedState.phase === "playing",
        });
      } catch (error) {
        callback?.({
          success: false,
          message: error instanceof Error ? error.message : "Greška.",
        });
      } finally {
        if (revealRoomCode) {
          pendingDeclarationReveals.delete(revealRoomCode);
        }
        if (belotRoomCode) {
          pendingRoomOperations.delete(belotRoomCode);
        }
      }
    },
  );

  // PROLAZ PRI BIRANJU ADUTA
  socket.on("pass_trump", (callback) => {
    try {
      const room = roomManager.getPlayerRoom(socket.id);

      if (!room) {
        throw new Error("Nisi u sobi.");
      }

      const gameState = activeGames.get(room.code);
        const turnDeadline = turnTimers.getDeadline(room.code);
        if (turnDeadline !== null && Date.now() >= turnDeadline) {
          throw new Error("Vrijeme za potez je isteklo.");
        }

      if (!gameState) {
        throw new Error("Partija nije pronađena.");
      }

      const player = gameState.players.find(
        (item) => item.socketId === socket.id,
      );

      if (!player) {
        throw new Error("Nisi dio ove partije.");
      }

      if (gameState.trumpTurnPlayerNumber !== player.playerNumber) {
        throw new Error("Nisi ti na redu za biranje aduta.");
      }

      const updatedState = passTrump(gameState);

      activeGames.set(room.code, updatedState);

      broadcastGameState(updatedState);

      callback?.({
        success: true,
      });
    } catch (error) {
      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    }
  });

  // TODO OBRISATI
  socket.on("test_next_deal", () => {
    try {
      const room = roomManager.getPlayerRoom(socket.id);

      if (!room) {
        throw new Error("Nisi u sobi.");
      }

      const gameState = activeGames.get(room.code);
        const turnDeadline = turnTimers.getDeadline(room.code);
        if (turnDeadline !== null && Date.now() >= turnDeadline) {
          throw new Error("Vrijeme za potez je isteklo.");
        }

      if (!gameState) {
        throw new Error("Partija nije pronađena.");
      }

      if (gameState.phase === "finished" || pendingRoomOperations.has(room.code) || pendingDeclarationReveals.has(room.code) || pendingTrickResolutions.has(room.code)) {
        throw new Error("Partija trenutno nije dostupna za testno dijeljenje.");
      }
      const nextState = createNextDeal({
        ...gameState,
        phase: "round_finished",
      });

      activeGames.set(room.code, nextState);
      broadcastGameState(nextState);
    } catch (error) {
      console.error("Greška testnog dijeljenja:", error);
    }
  });

  // IGRANJE KARTE
  // Provjera prije pitanja za belu; pravila ostaju na serveru.
  socket.on("validate_card", (data: { card: Card }, callback) => {
    try {
      const room = roomManager.getPlayerRoom(socket.id);
      if (!room) throw new Error("Nisi u sobi.");
      const state = activeGames.get(room.code);
      if (!state || state.phase !== "playing")
        throw new Error("Trenutno nije moguce odigrati kartu.");
      if (
        pendingTrickResolutions.has(room.code) ||
        pendingDeclarationReveals.has(room.code)
      ) {
        throw new Error("Pricekaj da se zavrsi prikaz stiha.");
      }
      const player = state.players.find((item) => item.socketId === socket.id);
      if (!player || player.playerNumber !== state.currentPlayerNumber) {
        throw new Error("Nisi na potezu.");
      }
      const legal = getLegalCards(
        player.hand,
        state.currentTrick[0]?.card.suit ?? null,
        state.trumpSuit!,
        state.currentTrick,
      );
      if (
        !legal.some(
          (card) =>
            card.suit === data.card?.suit && card.rank === data.card?.rank,
        )
      ) {
        throw new Error("Ta karta nije dozvoljena.");
      }
      callback({ success: true });
    } catch (error) {
      callback({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Kartu nije moguce odigrati.",
      });
    }
  });

  socket.on(
    "play_card",
    async (
      data: {
        card: Card;
        announceBela?: boolean;
      },
      callback,
    ) => {
      let lockedRoomCode: string | null = null;
      let previousGameState: GameState | null = null;
      let visibleTrickState: GameState | null = null;
      let finishingRoomCode: string | null = null;

      try {
        const room = roomManager.getPlayerRoom(socket.id);

        if (!room) {
          throw new Error("Nisi u sobi.");
        }

        const gameState = activeGames.get(room.code);
        const turnDeadline = turnTimers.getDeadline(room.code);
        if (turnDeadline !== null && Date.now() >= turnDeadline) {
          throw new Error("Vrijeme za potez je isteklo.");
        }

        if (!gameState) {
          throw new Error("Partija nije pronađena.");
        }

        if (
          pendingTrickResolutions.has(room.code) ||
          pendingDeclarationReveals.has(room.code)
        ) {
          throw new Error("Pričekaj da se završi prikaz štiha.");
        }

        previousGameState = gameState;

        const player = gameState.players.find(
          (item) => item.socketId === socket.id,
        );

        if (!player) {
          throw new Error("Nisi dio ove partije.");
        }

        // Izračunavanje poteza na serveru.
        const updatedState = playCard(
          gameState,
          player.playerNumber,
          data.card,
          data.announceBela ?? false,
        );

        if (
          gameState.currentTrick.length === 3 &&
          updatedState.currentTrick.length === 0
        ) {
          pendingTrickResolutions.add(room.code);
          lockedRoomCode = room.code;

          const revealedPlayers = gameState.players.map((gamePlayer) =>
            gamePlayer.playerNumber === player.playerNumber
              ? {
                  ...gamePlayer,
                  hand: gamePlayer.hand.filter(
                    (card) =>
                      card.suit !== data.card.suit ||
                      card.rank !== data.card.rank,
                  ),
                }
              : gamePlayer,
          );
          const revealState: GameState = {
            ...gameState,
            players: revealedPlayers,
            currentTrick: [
              ...gameState.currentTrick,
              { playerNumber: player.playerNumber, card: data.card },
            ],
            currentPlayerNumber: 0,
          };

          visibleTrickState = revealState;
          activeGames.set(room.code, revealState);
          broadcastGameState(revealState);

          // Kratko pokazujemo cijeli stih, zatim svi klijenti istodobno
          // animiraju cetiri karte prema pobjedniku.
          await new Promise((resolve) => setTimeout(resolve, 1000));

          if (activeGames.get(room.code) !== revealState) {
            throw new Error("Partija je prekinuta tijekom prikaza stiha.");
          }

          const winningCard = getTrickWinner(
            revealState.currentTrick,
            revealState.trumpSuit!,
          );
          for (const gamePlayer of revealState.players) {
            io.to(gamePlayer.socketId).emit("trick_collect", {
              winnerPlayerNumber: winningCard.playerNumber,
            });
          }

          await new Promise((resolve) => setTimeout(resolve, 950));

          if (activeGames.get(room.code) !== revealState) {
            throw new Error("Partija je prekinuta tijekom prikaza štiha.");
          }
        }

        // Spremamo kumulativni rezultat nakon svakog završenog dijeljenja.
        if (
          updatedState.phase === "round_finished" ||
          updatedState.phase === "finished"
        ) {
          if (!lockedRoomCode) {
            pendingTrickResolutions.add(room.code);
            lockedRoomCode = room.code;
            stopTurnTimer(room.code);
          }
          // Kod DOSTA partija moze zavrsiti usred dijeljenja bez finalScore.
          if (
            updatedState.callingTeam === null ||
            (updatedState.phase === "round_finished" &&
              !updatedState.finalScore)
          ) {
            throw new Error("Konačni rezultat nije ispravno izračunat.");
          }

          if (updatedState.phase === "finished") {
            if (updatedState.matchWinnerTeam === null) {
              throw new Error("Zavrseni mec nema pobjednika.");
            }

            if (pendingRoomOperations.has(room.code)) {
              throw new Error("Soba je u postupku zatvaranja.");
            }
            pendingRoomOperations.add(room.code);
            finishingRoomCode = room.code;
            // Jedna transakcija sprema rezultat, statistiku i priprema revanš.
            await finishMatchWithStats({
              roomCode: room.code,
              winnerTeam: updatedState.matchWinnerTeam,
              team1Score: updatedState.team1MatchScore,
              team2Score: updatedState.team2MatchScore,
              callingTeam: updatedState.callingTeam,
              contractMade: updatedState.finalScore?.contractMade ?? null,
              declarationPoints:
                updatedState.finalScore?.declarationPoints ??
                updatedState.team1DeclaredPoints +
                  updatedState.team2DeclaredPoints,
              team1Bela:
                updatedState.finalScore?.team1Bela ?? updatedState.team1Bela,
              team2Bela:
                updatedState.finalScore?.team2Bela ?? updatedState.team2Bela,
              rematchRoom: { isPublic: room.isPublic, minRating: room.minRating },
            });
          } else {
            const [savedGame] = await db
              .update(games)
              .set({
                status: "playing",
                finishedAt: null,
                team1Score: updatedState.team1MatchScore,
                team2Score: updatedState.team2MatchScore,
                callingTeam: updatedState.callingTeam,
                contractMade: updatedState.finalScore?.contractMade ?? null,
                declarationPoints:
                  updatedState.finalScore?.declarationPoints ??
                  updatedState.team1DeclaredPoints +
                    updatedState.team2DeclaredPoints,
                team1Bela:
                  updatedState.finalScore?.team1Bela ?? updatedState.team1Bela,
                team2Bela:
                  updatedState.finalScore?.team2Bela ?? updatedState.team2Bela,
              })
              .where(
                and(eq(games.roomCode, room.code), eq(games.status, "playing")),
              )
              .returning({ id: games.id });

            if (!savedGame) {
              throw new Error(
                "Rezultat nije spremljen. Partija nije pronađena ili je već završena.",
              );
            }
          }

          console.log("Konačni rezultat spremljen u bazu:", {
            roomCode: room.code,
            round: updatedState.roundNumber,
            team1: updatedState.team1MatchScore,
            team2: updatedState.team2MatchScore,
            matchFinished: updatedState.phase === "finished",
          });
        }

        if (lockedRoomCode) {
          pendingTrickResolutions.delete(lockedRoomCode);
          lockedRoomCode = null;
        }
        // Ažuriranje stanja partije u memoriji servera.
        activeGames.set(room.code, updatedState);

        // Svaki igrač dobiva vlastiti prikaz partije.
        broadcastGameState(updatedState);

        if (
          updatedState.phase === "finished" &&
          updatedState.matchWinnerTeam !== null
        ) {
          // Kratko prikaži pobjednika, zatim vrati sve u postojeću čekaonicu.
          await new Promise<void>(resolve => setTimeout(resolve, 3000));
          returnFinishedMatchToRoom(room, updatedState);
        }

        if (updatedState.phase === "round_finished") {
          await new Promise((resolve) => setTimeout(resolve, 3000));

          // Provjera da se stanje u međuvremenu nije promijenilo.
          if (activeGames.get(room.code) === updatedState) {
            const nextState = createNextDeal(updatedState);

            activeGames.set(room.code, nextState);
            broadcastGameState(nextState);
          }
        }

        callback?.({
          success: true,
        });
      } catch (error) {
        if (
          lockedRoomCode &&
          previousGameState &&
          visibleTrickState &&
          activeGames.get(lockedRoomCode) === visibleTrickState
        ) {
          activeGames.set(lockedRoomCode, previousGameState);
          pendingTrickResolutions.delete(lockedRoomCode);
          lockedRoomCode = null;
          broadcastGameState(previousGameState);
        }

        callback?.({
          success: false,
          message: error instanceof Error ? error.message : "Greška.",
        });
      } finally {
        if (finishingRoomCode) pendingRoomOperations.delete(finishingRoomCode);
        if (lockedRoomCode) {
          pendingTrickResolutions.delete(lockedRoomCode);
          const current = activeGames.get(lockedRoomCode);
          if (current) broadcastGameState(current);
        }
      }
    },
  );

  /* socket.on("start_next_deal", (callback) => {
    try {
      const room = roomManager.getPlayerRoom(socket.id);

      if (!room) {
        throw new Error("Nisi u sobi.");
      }

      const host = room.players.find((player) => player.id === socket.id);

      if (!host?.isHost) {
        throw new Error("Samo domaćin može pokrenuti novo dijeljenje.");
      }

      const gameState = activeGames.get(room.code);
        const turnDeadline = turnTimers.getDeadline(room.code);
        if (turnDeadline !== null && Date.now() >= turnDeadline) {
          throw new Error("Vrijeme za potez je isteklo.");
        }

      if (!gameState) {
        throw new Error("Partija nije pronađena.");
      }

      const nextState = createNextDeal(gameState);
      activeGames.set(room.code, nextState);
      broadcastGameState(nextState);

      callback?.({ success: true });
    } catch (error) {
      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    }
  }); */

  // POKRETANJE PARTIJE
  socket.on("start_game", async (callback) => {
    let lockedRoomCode: string | null = null;
    try {
      const existingRoom = roomManager.getPlayerRoom(socket.id);

      if (!existingRoom) {
        throw new Error("Nisi u sobi.");
      }

      if (activeGames.has(existingRoom.code)) {
        throw new Error("Partija je već pokrenuta.");
      }

      if (pendingRoomOperations.has(existingRoom.code)) {
        throw new Error("Pričekaj završetak promjene mjesta igrača.");
      }

      pendingRoomOperations.add(existingRoom.code);
      lockedRoomCode = existingRoom.code;
      if (existingRoom.players.some(p => !io.sockets.sockets.get(p.id)?.connected)) {
        throw new Error("Svi igrači moraju biti povezani.");
      }
      // Provjera domaćina, četiri igrača i njihove spremnosti.
      const room = roomManager.startGame(socket.id);

      // Stvaranje partije i dijeljenje početnih 6 karata.
      const gameState = createGameState(
        room.code,
        room.players.map((player) => ({
          socketId: player.id,
          username: player.username,
        })),
        1,
        {
          matchSettings: {
            gameType: room.gameType,
            targetScore: room.targetScore,
            turnDuration: room.turnDuration,
          },
        },
      );
      const seededGameState = seedBelaTestHand(
        gameState,
        authenticatedUser.email,
        socket.id,
      );

      // Ažuriranje statusa sobe u bazi.
      const [updatedGame] = await db
        .update(games)
        .set({
          status: "playing",
          finishedAt: null,
          team1Score: 0,
          team2Score: 0,
          callingTeam: null,
          contractMade: null,
          declarationPoints: 0,
          team1Bela: 0,
          team2Bela: 0,
        })
        .where(eq(games.roomCode, room.code))
        .returning({ id: games.id });

      if (!updatedGame) {
        throw new Error("Partija nije pronađena u bazi.");
      }

      // Spremanje aktivne partije u memoriju servera.
      activeGames.set(room.code, seededGameState);
      syncTurnTimer(seededGameState);

      // Svaki igrač dobiva vlastiti prikaz partije.
      for (const player of room.players) {
        io.to(player.id).emit(
          "game_started",
          getPlayerGameView(seededGameState, player.id),
        );
      }

      // Obavještavanje sobe o promjeni statusa.
      io.to(room.code).emit("room_updated", roomWithIpWarnings(room));

      // Uklanjanje sobe iz javnog popisa.
      io.emit("public_rooms_updated", roomManager.listPublicRooms());

      callback?.({
        success: true,
        room,
      });
    } catch (error) {
      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    } finally {
      if (lockedRoomCode !== null) {
        pendingRoomOperations.delete(lockedRoomCode);
      }
    }
  });
}
