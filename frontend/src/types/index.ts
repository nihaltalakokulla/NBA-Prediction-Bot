export interface TeamBrief {
  id: number
  abbreviation: string
  display_name: string
  short_name: string
  conference: 'East' | 'West' | string
  color: string
  alternate_color: string
  slug: string
}

export interface TeamStats {
  season: number
  games: number
  wins: number
  losses: number
  win_pct: number
  points_per_game: number
  opp_points_per_game: number
  point_diff: number
  home_record: string
  away_record: string
  last10_record: string
  last10_win_pct: number
  streak: string
  recent_results: string[]
  off_rating: number | null
  def_rating: number | null
  net_rating: number | null
  pace: number | null
  srs: number | null
  conference_rank: number | null
  league_rank: number | null
  rating_source: string
  updated_at: string
}

export interface Team extends TeamBrief {
  location: string
  name: string
  stats: TeamStats | null
}

export interface TeamsResponse {
  season: number
  season_label: string
  teams: Team[]
}

export interface Game {
  id: string
  date: string
  date_utc: string
  season: number
  status: string
  completed: boolean
  home_team: TeamBrief
  away_team: TeamBrief
  home_score: number | null
  away_score: number | null
  winner_id: number | null
  neutral_site: boolean
  venue: string
}

export interface Factor {
  key: string
  label: string
  detail: string
  contribution: number
  edge: number
  favors: 'home' | 'away'
  team: string
  impact: number
}

export interface ComparisonRow {
  label: string
  home_value: string
  away_value: string
  favors: 'home' | 'away' | null
}

export interface CalibrationContext {
  available: boolean
  bin_low?: number
  bin_high?: number
  observed_rate?: number
  sample_size: number
  predicted_rate?: number
}

export interface Confidence {
  level: 'High' | 'Medium' | 'Low'
  score: number
  basis: string
  calibration: CalibrationContext
  note: string
}

export interface PredictionResult {
  prediction_id?: string
  created_at?: string
  source?: string
  home_team: TeamBrief
  away_team: TeamBrief
  home_win_probability: number
  away_win_probability: number
  predicted_winner: TeamBrief
  predicted_home_score: number
  predicted_away_score: number
  confidence: Confidence
  factors: Factor[]
  comparison: ComparisonRow[]
  recent_form: {
    home: { results: boolean[]; streak: string; last_10: string }
    away: { results: boolean[]; streak: string; last_10: string }
  }
  model: {
    version: string
    algorithm: string
    test_accuracy: number | null
    test_log_loss: number | null
    test_brier: number | null
    test_games: number | null
    test_season: string | null
  }
  prediction_timestamp: string
  data_as_of: string | null
  reference_date: string
  upcoming_game_id: string | null
  upcoming_game_date: string | null
  warnings: string[]
  disclaimer: string
}

export interface PredictionHistoryItem {
  id: string
  created_at: string
  season: number
  game_date: string | null
  game_id: string | null
  home_team: TeamBrief
  away_team: TeamBrief
  home_win_probability: number
  away_win_probability: number
  predicted_winner: TeamBrief
  predicted_home_score: number | null
  predicted_away_score: number | null
  confidence_level: string
  confidence_score: number
  actual_home_score: number | null
  actual_away_score: number | null
  actual_winner: TeamBrief | null
  correct: boolean | null
  model_version: string
  source: 'live' | 'backtest'
  resolved: boolean
}

export interface PredictionsResponse {
  total: number
  limit: number
  offset: number
  predictions: PredictionHistoryItem[]
}

export interface LeagueStats {
  season: number
  season_label: string
  averages: {
    points_per_game: number
    opp_points_per_game: number
    off_rating: number
    def_rating: number
    pace: number
    home_win_pct: number
  }
  leaders: Array<TeamBrief & {
    net_rating: number
    off_rating: number
    def_rating: number
    win_pct: number
    record: string
  }>
}

export interface DataFreshness {
  latest_game_date: string | null
  next_game_date: string | null
  generated_at: string | null
  games_completed: number | null
  sources: Record<string, string>
  limitations: string[]
}

export interface ModelHeadline {
  accuracy: number
  precision: number
  recall: number
  f1: number
  log_loss: number
  brier: number
  roc_auc: number
  games: number
  calibration_error: number
  test_season: string
}

export interface DashboardResponse {
  season: number
  season_label: string
  generated_at: string
  teams: Team[]
  recent_games: Game[]
  upcoming_games: Game[]
  power_rankings: Team[]
  league: LeagueStats
  model: {
    version: string
    best_model: string
    headline: ModelHeadline
    trained_at: string
    score_model: ScoreModelMetrics
  }
  prediction_accuracy: {
    resolved: number
    correct: number
    accuracy: number | null
    live_predictions: number
  }
  recent_predictions: PredictionHistoryItem[]
  data: DataFreshness
}

export interface ModelCandidate {
  name: string
  validation: MetricBlock
  calibrated_validation: MetricBlock
  test: MetricBlock
  raw_test: MetricBlock
  calibration_method: string
}

export interface MetricBlock {
  accuracy: number
  precision: number
  recall: number
  f1: number
  log_loss: number
  brier: number
  roc_auc: number
  games: number
}

export interface ScoreModelMetrics {
  home_score_mae: number
  away_score_mae: number
  margin_mae: number
  total_mae: number
  test_games: number
}

export interface CalibrationBin {
  bin_low: number
  bin_high: number
  bin_center: number
  predicted: number
  observed: number
  count: number
}

export interface SeasonMetric extends MetricBlock {
  season: number
  season_label: string
  sample: 'in_sample' | 'validation' | 'test'
}

export interface FeatureImportance {
  feature: string
  label: string
  importance: number
}

export interface ModelPerformanceResponse {
  model_version: string
  trained_at: string
  best_model: string
  selection_rule: string
  headline: ModelHeadline
  candidates: ModelCandidate[]
  calibration: CalibrationBin[]
  by_season: SeasonMetric[]
  feature_importance: FeatureImportance[]
  score_model: ScoreModelMetrics
  training: {
    train_games: number
    validation_games: number
    test_games: number
    train_seasons: number[]
    validation_season: number
    test_season: number
    train_date_range: [string, string]
    test_date_range: [string, string]
    feature_count: number
    home_win_rate_test: number
  }
  models_compared: string[]
  notes: string[]
  data: DataFreshness
  probability_policy: string
}

export interface TeamDetailResponse {
  team: Team
  season: number
  recent_games: Game[]
  upcoming_games: Game[]
  season_history: Array<{
    season: number
    season_label: string
    wins: number
    losses: number
    win_pct: number
    net_rating: number | null
  }>
}
