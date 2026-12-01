import type {
  DashboardResponse,
  Game,
  LeagueStats,
  ModelPerformanceResponse,
  PredictionResult,
  PredictionsResponse,
  TeamDetailResponse,
  TeamsResponse,
} from '../types'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const detail = (payload as Record<string, unknown>).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail
        .map((item) => {
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as Record<string, unknown>).msg)
          }
          return String(item)
        })
        .join(' ')
    }
  }
  return fallback
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  if (!response.ok) {
    let payload: unknown = null
    try {
      payload = await response.json()
    } catch {
      // keep the status-based message
    }
    throw new ApiError(
      errorMessage(payload, `Request failed (${response.status})`),
      response.status,
    )
  }
  return response.json() as Promise<T>
}

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  )
  if (!entries.length) return ''
  return `?${new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString()}`
}

export const api = {
  dashboard: () => request<DashboardResponse>('/dashboard'),
  teams: () => request<TeamsResponse>('/teams'),
  team: (teamId: number | string) => request<TeamDetailResponse>(`/teams/${teamId}`),
  stats: () => request<LeagueStats>('/stats'),
  recentGames: (limit = 10) => request<{ games: Game[] }>(`/games/recent${query({ limit })}`),
  upcomingGames: (limit = 10) =>
    request<{ games: Game[] }>(`/games/upcoming${query({ limit })}`),
  predict: (homeTeamId: number, awayTeamId: number) =>
    request<PredictionResult>('/predict', {
      method: 'POST',
      body: JSON.stringify({ home_team_id: homeTeamId, away_team_id: awayTeamId }),
    }),
  predictions: (params: {
    teamId?: number | null
    season?: number | null
    correct?: boolean | null
    source?: string | null
    limit?: number
    offset?: number
  }) =>
    request<PredictionsResponse>(
      `/predictions${query({
        team_id: params.teamId,
        season: params.season,
        correct: params.correct,
        source: params.source,
        limit: params.limit,
        offset: params.offset,
      })}`,
    ),
  predictionSummary: () =>
    request<{
      resolved: number
      correct: number
      accuracy: number | null
      live_predictions: number
    }>('/predictions/summary'),
  modelPerformance: () => request<ModelPerformanceResponse>('/model/performance'),
  health: () =>
    request<{ status: string; model_ready: boolean; data_as_of: string | null; version: string | null }>(
      '/health',
    ),
}
