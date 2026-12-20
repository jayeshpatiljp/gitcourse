import type { SQSEvent } from "aws-lambda";
import { getPool } from "./db";

interface SessionCompletedMessage {
  type: "session_completed";
  sessionId: string;
  playerId: string;
  countryCode: string | null;
  totalPoints: number;
}

export async function handler(event: SQSEvent) {
  const pool = await getPool();

  for (const record of event.Records) {
    const msg = JSON.parse(record.body) as SessionCompletedMessage;
    if (msg.type !== "session_completed") continue;

    const today = new Date().toISOString().slice(0, 10);
    await pool.query(
      `INSERT INTO leaderboard_daily (leaderboard_date, scope, subject_key, player_id, points, games_played)
       VALUES ($1::date, 'global', $2, $2, $3, 1)
       ON CONFLICT (leaderboard_date, scope, subject_key)
       DO UPDATE SET points = leaderboard_daily.points + EXCLUDED.points,
                     games_played = leaderboard_daily.games_played + 1,
                     updated_at = now()`,
      [today, msg.playerId, msg.totalPoints]
    );

    if (msg.countryCode) {
      await pool.query(
        `INSERT INTO leaderboard_daily (leaderboard_date, scope, subject_key, country_code, points, games_played)
         VALUES ($1::date, 'country', $2, $2, $3, 1)
         ON CONFLICT (leaderboard_date, scope, subject_key)
         DO UPDATE SET points = leaderboard_daily.points + EXCLUDED.points,
                       games_played = leaderboard_daily.games_played + 1,
                       updated_at = now()`,
        [today, msg.countryCode, msg.totalPoints]
      );
    }
  }
}
