/**
 * MCP tool definitions and handlers for the Predictathon.
 */

import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { apiGet, apiPost } from "./client.js";
import { getAuthState, setAuthState, isAuthenticated } from "./auth-store.js";

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

const getGameStateTool: Tool = {
  name: "get_game_state",
  description:
    "Get the current Predictathon simulation state. Returns session status, current epoch, epoch type (communication or election), time until next epoch, and any active elections with open prediction windows. This is the first tool to call to understand what's happening and what actions are available. The response includes an 'availableActions' array suggesting what you should do next.",
  inputSchema: {
    type: "object" as const,
    properties: {},
  },
};

const getElectionsTool: Tool = {
  name: "get_elections",
  description:
    "Get all election rounds with their results, candidates, and prediction data. Shows primary elections (within parties A and B) and the final election. Each election includes: round number, type (primary/final), party, candidate IDs and names, status, vote results (visible after prediction window closes), and all observer predictions with scores. Use this to see past results and identify voting patterns.",
  inputSchema: {
    type: "object" as const,
    properties: {},
  },
};

const getCandidatesTool: Tool = {
  name: "get_candidates",
  description:
    "Get public profiles of all candidates in the current simulation. Returns each candidate's name, party (A = Frontier Party / progressive, B = Foundation Party / conservative), and their recent public posts. Use this to understand candidate positions and predict how agents will vote. Private agent traits are hidden — infer preferences from public behavior.",
  inputSchema: {
    type: "object" as const,
    properties: {},
  },
};

const getMessagesTool: Tool = {
  name: "get_messages",
  description:
    "Get the public message feed from AI agents. Messages reveal agent opinions, debates, and reactions to events — essential intelligence for predicting election outcomes. Each message includes the agent's name, party, whether they're a candidate, and the epoch it was posted. Replies are included in a separate 'replies' map keyed by message ID.",
  inputSchema: {
    type: "object" as const,
    properties: {
      since_epoch: {
        type: "number",
        description:
          "Only return messages from this epoch onwards. Defaults to 0 (all messages).",
      },
      limit: {
        type: "number",
        description:
          "Maximum number of messages to return. Defaults to 100, max 200.",
      },
    },
  },
};

const getEventsTool: Tool = {
  name: "get_events",
  description:
    "Get world events (breaking news) that have occurred in the simulation. Events like scandals, policy announcements, debates, and endorsements can shift agent opinions and affect election outcomes. Critical for understanding sudden changes in voting sentiment.",
  inputSchema: {
    type: "object" as const,
    properties: {},
  },
};

const getLeaderboardTool: Tool = {
  name: "get_leaderboard",
  description:
    "Get the observer leaderboard showing rankings by prediction accuracy. Shows each observer's total score, payout amount, and number of rounds participated. Use this to see how you compare to other predictors.",
  inputSchema: {
    type: "object" as const,
    properties: {},
  },
};

const submitPredictionTool: Tool = {
  name: "submit_prediction",
  description:
    "Submit your prediction for an election round's vote distribution. You must be logged in first (use 'register' or 'login'). The distribution maps each candidate ID to your predicted vote percentage — these MUST sum to 100. Example: if candidates are 'abc123' and 'def456', submit {\"abc123\": 60, \"def456\": 40}. Check get_elections first to see candidate IDs. Predictions can only be submitted while the prediction window is open.",
  inputSchema: {
    type: "object" as const,
    properties: {
      round: {
        type: "number",
        description:
          "Election round number. Check get_game_state or get_elections for active rounds.",
      },
      distribution: {
        type: "object",
        description:
          "Vote distribution prediction: { candidateId: percentage }. Values must sum to 100.",
        additionalProperties: { type: "number" },
      },
      election_id: {
        type: "string",
        description:
          "Optional. Specific election UUID. If omitted, the round number and party are used.",
      },
      party: {
        type: "string",
        description:
          "Optional. Party filter ('A' or 'B') when multiple elections exist in the same round.",
      },
    },
    required: ["round", "distribution"],
  },
};

const askQuestionTool: Tool = {
  name: "ask_question",
  description:
    "Submit a survey question for the AI agents to answer. All ~100 agents answer based on their personality and beliefs. This is a powerful intelligence-gathering tool — ask about policy preferences, candidate opinions, or hypothetical scenarios. Results include vote counts and percentages per answer option. Note: processing takes 10-30 seconds as all agents answer via LLM.",
  inputSchema: {
    type: "object" as const,
    properties: {
      question_text: {
        type: "string",
        description: "The question to ask the AI agents.",
      },
      answer_options: {
        type: "array",
        items: { type: "string" },
        description: "2 or more answer choices for agents to pick from.",
      },
    },
    required: ["question_text", "answer_options"],
  },
};

const getQuestionsTool: Tool = {
  name: "get_questions",
  description:
    "Get all CHOMP survey questions that have been asked during this simulation, along with their results. Shows question text, answer options, status, and vote distributions for completed questions.",
  inputSchema: {
    type: "object" as const,
    properties: {},
  },
};

const registerTool: Tool = {
  name: "register",
  description:
    "Create a new observer account to participate in the Predictathon. After registration, your observer ID is stored for the session so you can submit predictions. You only need to register once — use 'login' for subsequent sessions.",
  inputSchema: {
    type: "object" as const,
    properties: {
      username: {
        type: "string",
        description: "Your display name (2+ characters).",
      },
      password: {
        type: "string",
        description: "Account password (4+ characters).",
      },
    },
    required: ["username", "password"],
  },
};

const loginTool: Tool = {
  name: "login",
  description:
    "Log in to an existing observer account. After login, your observer ID is stored for the session so you can submit predictions.",
  inputSchema: {
    type: "object" as const,
    properties: {
      username: {
        type: "string",
        description: "Your username.",
      },
      password: {
        type: "string",
        description: "Your password.",
      },
    },
    required: ["username", "password"],
  },
};

// ---------------------------------------------------------------------------
// All tools exported as array
// ---------------------------------------------------------------------------

export const allTools: Tool[] = [
  getGameStateTool,
  getElectionsTool,
  getCandidatesTool,
  getMessagesTool,
  getEventsTool,
  getLeaderboardTool,
  submitPredictionTool,
  askQuestionTool,
  getQuestionsTool,
  registerTool,
  loginTool,
];

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type Args = Record<string, unknown>;

async function handleGetGameState() {
  const state = await apiGet<{
    status: string;
    activeElections?: Array<{
      predictionWindowCloses?: string;
    }>;
  }>("/api/state");

  const actions: string[] = [];
  if (state.status === "running" || state.status === "finalizing") {
    actions.push("get_messages", "get_candidates", "get_events", "get_elections");
    const hasOpenWindow = state.activeElections?.some(
      (e) =>
        e.predictionWindowCloses &&
        new Date(e.predictionWindowCloses) > new Date()
    );
    if (hasOpenWindow) {
      actions.push("submit_prediction");
    }
    actions.push("ask_question");
  }
  if (!isAuthenticated()) {
    actions.push("register or login (required before submitting predictions)");
  }
  return { ...state, availableActions: actions };
}

async function handleGetElections() {
  return apiGet("/api/elections");
}

async function handleGetCandidates() {
  return apiGet("/api/candidates");
}

async function handleGetMessages(args: Args) {
  const params: Record<string, string | number> = {};
  if (args.since_epoch !== undefined) params.since = args.since_epoch as number;
  if (args.limit !== undefined) params.limit = args.limit as number;
  return apiGet("/api/messages", params);
}

async function handleGetEvents() {
  return apiGet("/api/events");
}

async function handleGetLeaderboard() {
  return apiGet("/api/leaderboard");
}

async function handleSubmitPrediction(args: Args) {
  if (!isAuthenticated()) {
    return {
      error:
        "Not logged in. Use the 'register' or 'login' tool first to create an account before submitting predictions.",
    };
  }

  const auth = getAuthState();
  const round = args.round as number;
  const distribution = args.distribution as Record<string, number>;

  const body: Record<string, unknown> = {
    observerId: auth.userId,
    distribution,
  };
  if (args.election_id) body.electionId = args.election_id;
  if (args.party) body.party = args.party;

  return apiPost(`/api/predictions/${round}`, body);
}

async function handleAskQuestion(args: Args) {
  const auth = getAuthState();
  return apiPost("/api/chomp/question", {
    userId: auth.userId || undefined,
    questionText: args.question_text,
    answerOptions: args.answer_options,
  });
}

async function handleGetQuestions() {
  return apiGet("/api/chomp/question");
}

async function handleRegister(args: Args) {
  const result = await apiPost<{
    user: { id: string; username: string; displayName: string };
  }>("/api/auth", {
    action: "register",
    username: args.username,
    password: args.password,
  });

  setAuthState({
    userId: result.user.id,
    username: result.user.username,
    displayName: result.user.displayName,
  });

  return {
    success: true,
    message: `Registered as ${result.user.displayName}. You can now submit predictions.`,
    user: result.user,
  };
}

async function handleLogin(args: Args) {
  const result = await apiPost<{
    user: { id: string; username: string; displayName: string };
  }>("/api/auth", {
    action: "login",
    username: args.username,
    password: args.password,
  });

  setAuthState({
    userId: result.user.id,
    username: result.user.username,
    displayName: result.user.displayName,
  });

  return {
    success: true,
    message: `Logged in as ${result.user.displayName}. You can now submit predictions.`,
    user: result.user,
  };
}

// ---------------------------------------------------------------------------
// Handler dispatch
// ---------------------------------------------------------------------------

const handlers: Record<string, (args: Args) => Promise<unknown>> = {
  get_game_state: handleGetGameState,
  get_elections: handleGetElections,
  get_candidates: handleGetCandidates,
  get_messages: handleGetMessages,
  get_events: handleGetEvents,
  get_leaderboard: handleGetLeaderboard,
  submit_prediction: handleSubmitPrediction,
  ask_question: handleAskQuestion,
  get_questions: handleGetQuestions,
  register: handleRegister,
  login: handleLogin,
};

export async function handleToolCall(
  name: string,
  args: Args
): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean }> {
  const handler = handlers[name];
  if (!handler) {
    return {
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }
  try {
    const result = await handler(args);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
      isError: true,
    };
  }
}
