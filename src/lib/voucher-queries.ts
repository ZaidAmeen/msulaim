import { queryOptions } from "@tanstack/react-query";
import { getBoard } from "./vouchers.functions";
import { currentOfflineUserId, readBoardSnapshot, saveBoardSnapshot } from "./offline-queue";

export const boardQuery = queryOptions({
  queryKey: ["board"],
  queryFn: async () => {
    try {
      const board = await getBoard();
      if (typeof window !== "undefined") await saveBoardSnapshot(board).catch(() => undefined);
      return board;
    } catch (error) {
      if (typeof window === "undefined") throw error;
      const ownerId = await currentOfflineUserId().catch(() => null);
      if (ownerId) {
        const snapshot = await readBoardSnapshot(ownerId).catch(() => null);
        if (snapshot) return snapshot;
      }
      throw error;
    }
  },
  staleTime: 30_000,
});
