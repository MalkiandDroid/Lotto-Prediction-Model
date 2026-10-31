import assert from "node:assert/strict";
import test from "node:test";
import type { Draw } from "../shared/schema.ts";
import { api } from "../shared/routes.ts";
import {
  buildObservedDrawTransitions,
  generateEnsembleForecast,
} from "../server/ensemble.ts";

function draw(index: number, winningNumbers: number[], bonus: number): Draw {
  return {
    id: index + 1,
    drawDate: new Date(Date.UTC(2025, 0, index + 1)).toISOString().slice(0, 10),
    winningNumbers,
    bonus,
    extra: null,
    createdAt: new Date(Date.UTC(2025, 0, index + 1)),
  };
}

test("Markov edges cross adjacent draws only and keep winner and bonus roles distinct", () => {
  const edges = buildObservedDrawTransitions([
    draw(0, [1, 2, 3, 4, 5, 6], 7),
    draw(1, [11, 12, 13, 14, 15, 16], 17),
  ]);

  assert.equal(edges.length, 49);
  assert.ok(edges.every((edge) => edge.sourceDrawIndex === 0 && edge.targetDrawIndex === 1));
  assert.equal(edges.filter((edge) => edge.fromRole === "winning" && edge.toRole === "winning").length, 36);
  assert.equal(edges.filter((edge) => edge.fromRole === "winning" && edge.toRole === "bonus").length, 6);
  assert.equal(edges.filter((edge) => edge.fromRole === "bonus" && edge.toRole === "winning").length, 6);
  assert.equal(edges.filter((edge) => edge.fromRole === "bonus" && edge.toRole === "bonus").length, 1);
});

test("permuting stored winner positions does not change the transition event set", () => {
  const first = buildObservedDrawTransitions([
    draw(0, [1, 2, 3, 4, 5, 6], 7),
    draw(1, [11, 12, 13, 14, 15, 16], 17),
  ]);
  const permuted = buildObservedDrawTransitions([
    draw(0, [6, 4, 2, 5, 3, 1], 7),
    draw(1, [16, 14, 12, 15, 13, 11], 17),
  ]);
  const canonical = (edges: typeof first) => edges
    .map(({ fromNumber, toNumber, fromRole, toRole }) => [fromNumber, toNumber, fromRole, toRole].join(":"))
    .sort();
  assert.deepEqual(canonical(permuted), canonical(first));
});

test("RF and NN event targets include the bonus without assigning within-draw chronology", () => {
  const draws = Array.from({ length: 12 }, (_, index) =>
    draw(index, [1, 2, 3, 4, 5, 6], 59),
  ).reverse();
  const forecast = generateEnsembleForecast(draws);

  assert.equal(forecast.predictions.length, 10);
  assert.doesNotThrow(() => api.predictions.generate.responses[200].parse(forecast.predictions));
  assert.ok(forecast.predictions.every((prediction) =>
    prediction.numbers.length === 6
    && Array.isArray(prediction.details.structuralFlags)
    && Array.isArray(prediction.details.historicalRarity)
    && Array.isArray(prediction.details.modelAgreement)
    && typeof prediction.details.searchFallback === "boolean",
  ));
  assert.ok(Math.abs(forecast.rfEventProbabilities[58] - 1 / 7) < 1e-8);
  assert.ok(Math.abs(forecast.rfEventProbabilities[0] - 1 / 7) < 1e-8);
  assert.ok(Math.abs(forecast.nnEventProbabilities.reduce((sum, value) => sum + value, 0) - 1) < 1e-8);
});
