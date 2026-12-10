// Kodovi soba su četiri znamenke, uključujući početne nule.
export function getRoomCodeFromPath(pathname: string): string | undefined {
  return /^\/room\/(\d{4})$/.exec(pathname)?.[1];
}
