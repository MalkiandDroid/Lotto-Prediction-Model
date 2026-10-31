import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type {
  DigitPredecessorAuditResponse,
  DrawResponse,
  PredictionResponse,
  TicketReviewResponse,
  WalkForwardEvaluationResponse,
} from "@shared/routes";

// ============================================
// DATA HOOKS
// ============================================

export function useDraws(limit = 100) {
  return useQuery({
    queryKey: [api.draws.list.path, limit],
    queryFn: async () => {
      const url = buildUrl(api.draws.list.path) + `?limit=${limit}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch draws");
      return api.draws.list.responses[200].parse(await res.json());
    },
  });
}

export function useDrawStats() {
  return useQuery({
    queryKey: [api.draws.stats.path],
    queryFn: async () => {
      const res = await fetch(api.draws.stats.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return api.draws.stats.responses[200].parse(await res.json());
    },
  });
}

export function useDigitMutationDiagnostics() {
  return useQuery({
    queryKey: [api.digitMutations.get.path],
    queryFn: async () => {
      const res = await fetch(api.digitMutations.get.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch digit mutation diagnostics");
      return api.digitMutations.get.responses[200].parse(await res.json());
    },
  });
}

export function useDigitPredecessorAudit(targetNumber: number) {
  return useQuery<DigitPredecessorAuditResponse>({
    queryKey: [api.digitMutations.predecessorAudit.path, targetNumber],
    queryFn: async () => {
      const params = new URLSearchParams({ targetNumber: String(targetNumber), chainDepth: "3" });
      const res = await fetch(`${api.digitMutations.predecessorAudit.path}?${params}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch predecessor audit");
      return api.digitMutations.predecessorAudit.responses[200].parse(await res.json());
    },
  });
}

export function useWalkForwardEvaluation(folds: number) {
  return useQuery<WalkForwardEvaluationResponse>({
    queryKey: [api.walkForwardEvaluation.run.path, folds],
    queryFn: async () => {
      const params = new URLSearchParams({ folds: String(folds) });
      const response = await fetch(`${api.walkForwardEvaluation.run.path}?${params}`, {
        credentials: "include",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message ?? "Walk-forward evaluation failed.");
      }
      return api.walkForwardEvaluation.run.responses[200].parse(await response.json());
    },
    enabled: false,
    retry: false,
  });
}

export function usePredictions() {
  return useQuery({
    queryKey: [api.predictions.list.path],
    queryFn: async () => {
      const res = await fetch(api.predictions.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch predictions history");
      return api.predictions.list.responses[200].parse(await res.json());
    },
  });
}

export function useTicketReviews() {
  return useQuery<TicketReviewResponse>({
    queryKey: [api.ticketReviews.list.path],
    queryFn: async () => {
      const response = await fetch(api.ticketReviews.list.path, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to load ticket review history");
      return api.ticketReviews.list.responses[200].parse(await response.json());
    },
  });
}

// ============================================
// MUTATION HOOKS
// ============================================

export function useSyncDraws() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(api.draws.sync.path, {
        method: api.draws.sync.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to sync draws");
      return api.draws.sync.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.draws.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.draws.stats.path] });
      queryClient.invalidateQueries({ queryKey: [api.digitMutations.predecessorAudit.path] });
      queryClient.invalidateQueries({ queryKey: [api.ticketReviews.list.path] });
    },
  });
}

export function useGeneratePrediction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(api.predictions.generate.path, {
        method: api.predictions.generate.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to generate prediction");
      return api.predictions.generate.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.predictions.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.ticketReviews.list.path] });
    },
  });
}
