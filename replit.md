# NY Lotto 6/59 Ensemble

## Overview

This project is a React and Express dashboard for analyzing NY Lotto 6/59 draw history. It syncs historical results from the New York Socrata dataset and generates candidate tickets with the uploaded ensemble specification:

- flattened Markov number transitions
- sum-transition analysis and autocorrelation key lags
- quantile-binned sum HMM with Viterbi decoding
- draw-level feature regressors representing RF and NN components
- weighted voting and seven candidate filters

The main development workflow is `npm run dev`.

## User preferences

- Keep the dashboard dense, technical, and transparent about model outputs.
- Use the real synced NY Lotto history; do not seed fake lottery data.
- Treat predictions as analysis aids, not guarantees.