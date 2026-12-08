// Tilde's registry events: the organization's chat threads, runs, invocations and inference
// usage, pushed by Tilde once the environment turns registry events on. They say what a stage's
// thread is doing between the agent's own reports, and what it cost.
import { source, tilde } from "@trytilde/ontology";

// Tilde's registry events: each row as it is now, keyed by its id.
export const tildeEvents = source("tilde", {
  from: tilde.events(),
  streams: { public_chat_threads: {}, public_chat_runs: {}, public_chat_invocations: {}, public_inference_requests: {} },
});

export const tildeThreads = tildeEvents.public_chat_threads;
export const tildeRuns = tildeEvents.public_chat_runs;
export const tildeInvocations = tildeEvents.public_chat_invocations;
export const tildeInference = tildeEvents.public_inference_requests;
