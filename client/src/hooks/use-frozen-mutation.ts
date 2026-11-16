import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { frozenMutationApi } from "@shared/frozen-mutation";

export function useFrozenMutationHypotheses() {
  return useQuery({
    queryKey: [frozenMutationApi.path],
    queryFn: async () => {
      const response = await fetch(frozenMutationApi.path);
      if (!response.ok) throw new Error("Unable to load frozen hypotheses.");
      return frozenMutationApi.list.parse(await response.json());
    },
  });
}

export function useFreezeMutationHypothesis() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (targetNumber: number) => {
      const response = await fetch(frozenMutationApi.path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetNumber }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message ?? "Unable to freeze hypothesis.");
      }
      return frozenMutationApi.record.parse(await response.json());
    },
    onSuccess: () => client.invalidateQueries({ queryKey: [frozenMutationApi.path] }),
  });
}
