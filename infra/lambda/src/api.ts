import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import { randomUUID } from "crypto";
import { getPool } from "./db";

const sqs = new SQSClient({});

function json(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type,authorization,x-player-id,x-country-code",
    },
    body: JSON.stringify(body),
  };
}

function sanitizeDisplayName(raw?: string): string {
  const cleaned = (raw ?? "Challenger").trim().replace(/\s+/g, " ").slice(0, 40);
  return cleaned.length >= 2 ? cleaned : "Challenger";
}

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const method = event.requestContext.http.method.toUpperCase();
  const path = event.rawPath;

  if (method === "OPTIONS") {
    return json(204, {});
  }

  try {
    const pool = await getPool();

    if (method === "GET" && path === "/health") {
      await pool.query("SELECT 1");
      return json(200, { ok: true, service: "global-knowledge-arena", region: process.env.AWS_REGION ?? "ap-south-1" });
    }

    if (method === "GET" && path === "/api/bootstrap") {
      const detectedCountry = (
        event.headers["x-vercel-ip-country"] ??
        event.headers["cloudfront-viewer-country"] ??
        event.queryStringParameters?.country ??
        "IN"
      ).toUpperCase().slice(0, 2);

      const [catsRes, countriesRes, statsRes] = await Promise.all([
        pool.query(`SELECT slug, name FROM question_categories WHERE active = TRUE ORDER BY sort_order ASC`),
        pool.query(`SELECT code, name FROM countries WHERE active = TRUE ORDER BY name ASC`),
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM questions WHERE status = 'published') AS question_count,
            (SELECT COUNT(*)::int FROM quiz_sessions WHERE status = 'completed') AS completed_rounds,
            (SELECT COUNT(DISTINCT country_code_snapshot)::int FROM quiz_sessions WHERE status = 'completed' AND country_code_snapshot IS NOT NULL) AS active_countries
        `),
      ]);

      return json(200, {
        detectedCountry,
        categories: catsRes.rows,
        countries: countriesRes.rows,
        totals: statsRes.rows[0],
        cognito: {
          userPoolId: process.env.COGNITO_USER_POOL_ID ?? null,
          clientId: process.env.COGNITO_CLIENT_ID ?? null,
          region: process.env.AWS_REGION ?? "ap-south-1",
        },
      });
    }

    if (method === "GET" && path === "/api/leaderboard") {
      const [countryRes, playerRes] = await Promise.all([
        pool.query(`
          SELECT
            c.code AS country_code,
            c.name AS country_name,
            COALESCE(SUM(qs.total_points), 0)::bigint AS total_points,
            COUNT(qs.id)::int AS rounds_played,
            ROUND(AVG(qs.total_points), 1)::float AS avg_score,
            COALESCE((
              SELECT ROUND(100.0 * SUM(CASE WHEN qa.is_correct THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1)::float
              FROM quiz_answers qa
              JOIN quiz_sessions qs2 ON qs2.id = qa.session_id
              WHERE qs2.country_code_snapshot = c.code AND qs2.status = 'completed'
            ), 0)::float AS accuracy_pct
          FROM countries c
          JOIN quiz_sessions qs ON qs.country_code_snapshot = c.code AND qs.status = 'completed'
          GROUP BY c.code, c.name
          HAVING COUNT(qs.id) > 0
          ORDER BY total_points DESC, avg_score DESC
          LIMIT 50
        `),
        pool.query(`
          SELECT
            pp.id,
            pp.display_name,
            pp.country_code,
            c.name AS country_name,
            COALESCE(SUM(qs.total_points), 0)::bigint AS total_points,
            COUNT(qs.id)::int AS rounds_played,
            MAX(qs.total_points)::int AS best_round
          FROM player_profiles pp
          LEFT JOIN countries c ON c.code = pp.country_code
          JOIN quiz_sessions qs ON qs.player_id = pp.id AND qs.status = 'completed'
          WHERE pp.id <> 'system_curator'
          GROUP BY pp.id, pp.display_name, pp.country_code, c.name
          ORDER BY total_points DESC, best_round DESC
          LIMIT 25
        `),
      ]);

      return json(200, {
        countries: countryRes.rows,
        players: playerRes.rows,
        generatedAt: new Date().toISOString(),
      });
    }

    if (method === "POST" && path === "/api/players/upsert") {
      const body = JSON.parse(event.body ?? "{}") as {
        playerId?: string;
        displayName?: string;
        countryCode?: string;
      };
      const playerId = (body.playerId && body.playerId.trim().length >= 4)
        ? body.playerId.trim().slice(0, 80)
        : `guest_${randomUUID()}`;
      const displayName = sanitizeDisplayName(body.displayName);
      const countryCode = (body.countryCode ?? "IN").toUpperCase().slice(0, 2);

      const countryCheck = await pool.query(`SELECT code FROM countries WHERE code = $1`, [countryCode]);
      const validCountry = countryCheck.rows.length > 0 ? countryCode : "IN";

      await pool.query(
        `INSERT INTO player_profiles (id, display_name, country_code, locale)
         VALUES ($1, $2, $3, 'en')
         ON CONFLICT (id) DO UPDATE
           SET display_name = EXCLUDED.display_name,
               country_code = EXCLUDED.country_code,
               updated_at = now()`,
        [playerId, displayName, validCountry]
      );

      return json(200, { playerId, displayName, countryCode: validCountry });
    }

    if (method === "POST" && path === "/api/sessions/start") {
      const body = JSON.parse(event.body ?? "{}") as {
        playerId?: string;
        displayName?: string;
        countryCode?: string;
        category?: string;
        difficulty?: number | "all";
        mode?: "practice" | "ranked" | "multiplayer";
      };

      const playerId = (body.playerId && body.playerId.trim().length >= 4)
        ? body.playerId.trim().slice(0, 80)
        : `guest_${randomUUID()}`;
      const displayName = sanitizeDisplayName(body.displayName);
      const countryCode = (body.countryCode ?? "IN").toUpperCase().slice(0, 2);
      const mode = body.mode === "ranked" || body.mode === "multiplayer" ? body.mode : "practice";
      const categorySlug = body.category && body.category !== "all" ? body.category.toLowerCase() : null;
      const difficultyFilter =
        typeof body.difficulty === "number" && body.difficulty >= 1 && body.difficulty <= 5
          ? body.difficulty
          : null;

      const countryCheck = await pool.query(`SELECT code FROM countries WHERE code = $1`, [countryCode]);
      const validCountry = countryCheck.rows.length > 0 ? countryCode : "IN";

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        await client.query(
          `INSERT INTO player_profiles (id, display_name, country_code, locale)
           VALUES ($1, $2, $3, 'en')
           ON CONFLICT (id) DO UPDATE
             SET display_name = EXCLUDED.display_name,
                 country_code = EXCLUDED.country_code,
                 updated_at = now()`,
          [playerId, displayName, validCountry]
        );

        const qRes = await client.query<{
          question_id: string;
          version: number;
          category_name: string;
          difficulty: number;
          prompt: string;
          options: Array<{ id: string; text: string }>;
        }>(
          `SELECT
             q.id AS question_id,
             q.current_version AS version,
             qc.name AS category_name,
             qv.difficulty,
             qv.prompt,
             qv.options
           FROM questions q
           JOIN question_categories qc ON qc.id = q.category_id
           JOIN question_versions qv ON qv.question_id = q.id AND qv.version = q.current_version
           WHERE q.status = 'published'
             AND ($1::text IS NULL OR qc.slug = $1)
             AND ($2::smallint IS NULL OR qv.difficulty = $2)
           ORDER BY random()
           LIMIT 5`,
          [categorySlug, difficultyFilter]
        );

        if (qRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return json(404, { error: "No published questions available for this category" });
        }

        const sessRes = await client.query<{ id: string }>(
          `INSERT INTO quiz_sessions (player_id, mode, status, country_code_snapshot)
           VALUES ($1, $2, 'active', $3)
           RETURNING id`,
          [playerId, mode, validCountry]
        );
        const sessionId = sessRes.rows[0].id;

        const questionsOut = [];
        for (let idx = 0; idx < qRes.rows.length; idx++) {
          const row = qRes.rows[idx];
          const position = idx + 1;
          await client.query(
            `INSERT INTO quiz_session_questions (session_id, position, question_id, question_version, deadline_at)
             VALUES ($1, $2, $3, $4, now() + interval '25 seconds')`,
            [sessionId, position, row.question_id, row.version]
          );
          questionsOut.push({
            position,
            questionId: row.question_id,
            category: row.category_name,
            difficulty: row.difficulty,
            prompt: row.prompt,
            options: row.options,
          });
        }

        // For multiplayer duels, pair with a real recorded opponent session if available
        let opponent = null;
        if (mode === "multiplayer") {
          const oppRes = await client.query<{
            display_name: string;
            country_code: string;
            country_name: string;
            total_points: number;
          }>(
            `SELECT pp.display_name, qs.country_code_snapshot AS country_code, c.name AS country_name, qs.total_points
             FROM quiz_sessions qs
             JOIN player_profiles pp ON pp.id = qs.player_id
             LEFT JOIN countries c ON c.code = qs.country_code_snapshot
             WHERE qs.status = 'completed' AND qs.player_id <> $1
             ORDER BY random()
             LIMIT 1`,
            [playerId]
          );
          if (oppRes.rows.length > 0) {
            opponent = {
              displayName: oppRes.rows[0].display_name,
              countryCode: oppRes.rows[0].country_code,
              countryName: oppRes.rows[0].country_name,
              targetPoints: oppRes.rows[0].total_points,
              type: "recorded_challenger",
            };
          } else {
            opponent = {
              displayName: "Arena Bot (Baseline)",
              countryCode: validCountry === "JP" ? "DE" : "JP",
              countryName: validCountry === "JP" ? "Germany" : "Japan",
              targetPoints: 420,
              type: "baseline",
            };
          }
        }

        await client.query("COMMIT");
        return json(200, {
          sessionId,
          playerId,
          mode,
          countryCode: validCountry,
          questions: questionsOut,
          opponent,
        });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }

    const answerMatch = path.match(/^\/api\/sessions\/([^/]+)\/answer$/);
    if (method === "POST" && answerMatch) {
      const sessionId = answerMatch[1];
      const body = JSON.parse(event.body ?? "{}") as {
        playerId: string;
        position: number;
        selectedOptionId: string | null;
        responseMs: number;
        idempotencyKey?: string;
      };

      const position = Number(body.position);
      const responseMs = Math.max(0, Math.min(20000, Number(body.responseMs ?? 20000)));
      const idempotencyKey = body.idempotencyKey ?? randomUUID();

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const sessRes = await client.query<{
          player_id: string;
          mode: string;
          status: string;
          country_code_snapshot: string | null;
        }>(
          `SELECT player_id, mode, status, country_code_snapshot
           FROM quiz_sessions WHERE id = $1 FOR UPDATE`,
          [sessionId]
        );
        if (sessRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return json(404, { error: "Session not found" });
        }
        const sess = sessRes.rows[0];
        if (sess.player_id !== body.playerId) {
          await client.query("ROLLBACK");
          return json(403, { error: "Forbidden" });
        }

        const qRes = await client.query<{
          correct_option_id: string;
          explanation: string;
          difficulty: number;
        }>(
          `SELECT qv.correct_option_id, qv.explanation, qv.difficulty
           FROM quiz_session_questions qsq
           JOIN question_versions qv ON qv.question_id = qsq.question_id AND qv.version = qsq.question_version
           WHERE qsq.session_id = $1 AND qsq.position = $2`,
          [sessionId, position]
        );
        if (qRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return json(404, { error: "Question not found in session" });
        }

        const { correct_option_id, explanation, difficulty } = qRes.rows[0];
        const isCorrect = body.selectedOptionId !== null && body.selectedOptionId === correct_option_id;
        const speedBonus = isCorrect ? Math.round(((20000 - responseMs) / 20000) * 50) : 0;
        const difficultyBonus = isCorrect ? (difficulty - 1) * 15 : 0;
        const pointsAwarded = isCorrect ? 100 + speedBonus + difficultyBonus : 0;

        const ansRes = await client.query<{ id: string }>(
          `INSERT INTO quiz_answers (
             session_id, position, player_id, selected_option_id,
             is_correct, response_ms, points_awarded, idempotency_key
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (session_id, position, player_id) DO NOTHING
           RETURNING id`,
          [sessionId, position, body.playerId, body.selectedOptionId, isCorrect, responseMs, pointsAwarded, idempotencyKey]
        );

        if (ansRes.rows.length > 0 && pointsAwarded > 0) {
          await client.query(
            `INSERT INTO scoring_events (
               player_id, session_id, country_code_snapshot, event_type,
               points_delta, source_answer_id, idempotency_key
             ) VALUES ($1, $2, $3, 'answer_awarded', $4, $5, $6)`,
            [body.playerId, sessionId, sess.country_code_snapshot, pointsAwarded, ansRes.rows[0].id, randomUUID()]
          );
        }

        const countsRes = await client.query<{ answered: number; total: number; total_points: number }>(
          `SELECT
             (SELECT COUNT(*)::int FROM quiz_answers WHERE session_id = $1) AS answered,
             (SELECT COUNT(*)::int FROM quiz_session_questions WHERE session_id = $1) AS total,
             (SELECT COALESCE(SUM(points_awarded), 0)::int FROM quiz_answers WHERE session_id = $1) AS total_points`,
          [sessionId]
        );
        const { answered, total, total_points } = countsRes.rows[0];
        const completed = answered >= total;

        await client.query(
          `UPDATE quiz_sessions
           SET total_points = $2,
               status = CASE WHEN $3 THEN 'completed' ELSE status END,
               completed_at = CASE WHEN $3 AND completed_at IS NULL THEN now() ELSE completed_at END
           WHERE id = $1`,
          [sessionId, total_points, completed]
        );

        await client.query("COMMIT");

        if (completed && process.env.JOBS_QUEUE_URL) {
          await sqs.send(
            new SendMessageCommand({
              QueueUrl: process.env.JOBS_QUEUE_URL,
              MessageBody: JSON.stringify({
                type: "session_completed",
                sessionId,
                playerId: body.playerId,
                countryCode: sess.country_code_snapshot,
                totalPoints: total_points,
              }),
            })
          );
        }

        return json(200, {
          isCorrect,
          correctOptionId: correct_option_id,
          explanation,
          pointsAwarded,
          totalPoints: total_points,
          answered,
          total,
          completed,
        });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }

    const playerStatsMatch = path.match(/^\/api\/players\/([^/]+)\/stats$/);
    if (method === "GET" && playerStatsMatch) {
      const playerId = decodeURIComponent(playerStatsMatch[1]);
      const [summaryRes, recentRes] = await Promise.all([
        pool.query(
          `SELECT
             COUNT(*)::int AS rounds_played,
             COALESCE(MAX(total_points), 0)::int AS best_round,
             COALESCE(SUM(total_points), 0)::bigint AS total_points
           FROM quiz_sessions
           WHERE player_id = $1 AND status = 'completed'`,
          [playerId]
        ),
        pool.query(
          `SELECT id, mode, country_code_snapshot AS country_code, total_points, completed_at
           FROM quiz_sessions
           WHERE player_id = $1 AND status = 'completed'
           ORDER BY completed_at DESC
           LIMIT 10`,
          [playerId]
        ),
      ]);

      return json(200, {
        summary: summaryRes.rows[0],
        recentRounds: recentRes.rows,
      });
    }

    return json(404, { error: "Not found", path });
  } catch (err) {
    console.error("API error:", err);
    return json(500, { error: "Internal server error" });
  }
}
