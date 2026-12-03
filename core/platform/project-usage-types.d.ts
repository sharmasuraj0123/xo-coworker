export interface ProjectUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  totalTokens: number;
  sessionCount: number;
  dailyBreakdown: { date: string; tokens: number }[];
  sessions: { sessionId: string; totalTokens: number }[];
}
