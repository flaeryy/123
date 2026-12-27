export type BelotSuit = "hearts" | "diamonds" | "clubs" | "spades";
export type BelotRank = "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A";

export type BelotCard = {
  suit: BelotSuit;
  rank: BelotRank;
};

export type TablePlayer = {
  id: string;
  username: string;
  seat: 0 | 1 | 2 | 3;
  isDealer?: boolean;
  sameIpWarning?: boolean;
};

export type PlayedCard = {
  playerNumber: number;
  card: BelotCard;
};

export type ClientGamePlayer = {
  playerNumber: 1 | 2 | 3 | 4;
  socketId: string;
  username: string;
  team: 1 | 2;
  hand: BelotCard[];
  isDealer: boolean;
  sameIpWarning?: boolean;
};

export type ClientGameState = {
  turnDeadline?: number | null;
  turnDuration?: number | null;
  serverTime?: number;
  roomCode: string;
  players: ClientGamePlayer[];
  phase:
    | "dealing"
    | "trump_call"
    | "dealing_remaining"
    | "declarations"
    | "playing"
    | "round_finished"
    | "finished";
  trumpSuit: BelotSuit | null;
  trumpCallerPlayerNumber?: number | null;
  trumpTurnPlayerNumber: 1 | 2 | 3 | 4;
  declarationTurnPlayerNumber: 1 | 2 | 3 | 4 | null;
  completedDeclarationPlayers: number[];
  declarationAnnouncements?: { playerNumber: number; points: number[] }[];
  roundNumber: number;
  dealerPlayerNumber: 1 | 2 | 3 | 4;
  team1MatchScore: number;
  team2MatchScore: number;
  roundHistory: {
    roundNumber: number;
    team1: number;
    team2: number;
  }[];
  matchWinnerTeam: 1 | 2 | null;
  belotDeclaration?: { playerNumber: 1 | 2 | 3 | 4; suit: BelotSuit };
  team1DeclaredPoints: number;
  team2DeclaredPoints: number;
  team1Bela: number;
  team2Bela: number;
  belaAnnouncedBy?: 1 | 2 | 3 | 4 | null;
  activeDeclarations: {
    playerNumber: 1 | 2 | 3 | 4;
    cards: BelotCard[];
    points: number;
  }[];
  finalScore: {
    team1: number;
    team2: number;
    winningTeam: 1 | 2 | null;
    contractMade?: boolean;
    declarationPoints: number;
  } | null;
  currentPlayerNumber: number;
  currentTrick: PlayedCard[];
  team1TrickPoints: number;
  team2TrickPoints: number;
  myHand: BelotCard[];
};

export type User = {
  id: number;
  username: string;
  email: string;
};

export type AuthResponse = {
  success?: boolean;
  message?: string;
  sessionToken?: string;
  needsProfile?: boolean;
  user?: User;
};

export type Mode = "login" | "register";

export type Player = {
  id: string;
  userId: number;
  username: string;
  isHost: boolean;
  isReady: boolean;
  rating: number;
  avatarId?: number;
  seat: 1 | 2 | 3 | 4;
  sameIpWarning?: boolean;
};

export type RoomInvite = {
  roomCode: string;
  hostName: string;
  hostAvatarId?: number;
};

export type Room = {
  code: string;
  players: Player[];
  maxPlayers: 4;
  status: "waiting" | "playing";
  createdAt: string;
  isPublic: boolean;
  minRating: number;
  turnDuration: 15 | 30 | 45;
  gameType: "prolaz" | "dosta";
  targetScore: 201 | 501 | 701 | 1001;
};

export type ActiveGame = {
  teams?: string[];
  hostName: string;
  playerCount: number;
  maxPlayers: number;
};

export type RoomResponse = {
  onlineCount?: number;
  activeGames?: ActiveGame[];
  success: boolean;
  message?: string;
  room?: Room;
  rooms?: Room[];
};
