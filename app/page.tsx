"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Mode = "multiplayer" | "ranked" | "practice";

interface Category {
  slug: string;
  name: string;
}

interface Country {
  code: string;
  name: string;
}

interface QuestionItem {
  position: number;
  questionId: string;
  category: string;
  difficulty: number;
  prompt: string;
  options: Array<{ id: string; text: string }>;
}

interface OpponentInfo {
  displayName: string;
  countryCode: string;
  countryName: string;
  targetPoints: number;
  type: string;
}

interface CountryRow {
  country_code: string;
  country_name: string;
  total_points: string | number;
  rounds_played: number;
  avg_score: number;
  accuracy_pct: number;
}

interface PlayerRow {
  id: string;
  display_name: string;
  country_code: string;
  country_name: string;
  total_points: string | number;
  rounds_played: number;
  best_round: number;
}

function countryFlag(code?: string | null): string {
  if (!code || code.length !== 2) return "🌍";
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65
  );
}

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([
    { slug: "geography", name: "Geography" },
    { slug: "science", name: "Science" },
    { slug: "history", name: "History" },
    { slug: "mathematics", name: "Mathematics" },
    { slug: "technology", name: "Technology" },
    { slug: "nature", name: "Nature" },
  ]);
  const [countries, setCountries] = useState<Country[]>([
    { code: "IN", name: "India" },
    { code: "US", name: "United States" },
    { code: "GB", name: "United Kingdom" },
    { code: "CA", name: "Canada" },
    { code: "DE", name: "Germany" },
    { code: "JP", name: "Japan" },
  ]);
  const [totals, setTotals] = useState({ question_count: 48, completed_rounds: 0, active_countries: 0 });

  const [playerId, setPlayerId] = useState<string>("");
  const [displayName, setDisplayName] = useState<string>("Challenger");
  const [countryCode, setCountryCode] = useState<string>("IN");
  const [mode, setMode] = useState<Mode>("multiplayer");
  const [cat, setCat] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<number | "all">("all");

  const [playerStats, setPlayerStats] = useState({ rounds_played: 0, best_round: 0, total_points: 0 });
  const [leaderboardCountries, setLeaderboardCountries] = useState<CountryRow[]>([]);
  const [leaderboardPlayers, setLeaderboardPlayers] = useState<PlayerRow[]>([]);
  const [search, setSearch] = useState<string>("");

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [round, setRound] = useState<QuestionItem[]>([]);
  const [opponent, setOpponent] = useState<OpponentInfo | null>(null);
  const [idx, setIdx] = useState(0);
  const [time, setTime] = useState(20);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    correctOptionId: string;
    explanation: string;
    pointsAwarded: number;
    totalPoints: number;
  } | null>(null);
  const [roundScore, setRoundScore] = useState(0);
  const questionStartRef = useRef<number>(Date.now());

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await fetch("/api/leaderboard", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setLeaderboardCountries(data.countries ?? []);
      setLeaderboardPlayers(data.players ?? []);
    } catch {
      // ignore transient network errors
    }
  }, []);

  const loadPlayerStats = useCallback(async (pid: string) => {
    if (!pid) return;
    try {
      const res = await fetch(`/api/players/${encodeURIComponent(pid)}/stats`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.summary) {
        setPlayerStats({
          rounds_played: Number(data.summary.rounds_played ?? 0),
          best_round: Number(data.summary.best_round ?? 0),
          total_points: Number(data.summary.total_points ?? 0),
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let storedId = "";
    let storedName = "Challenger";
    let storedCountry = "";
    try {
      storedId = localStorage.getItem("wsc-player-id") || "";
      storedName = localStorage.getItem("wsc-display-name") || "Challenger";
      storedCountry = localStorage.getItem("wsc-country") || "";
    } catch {
      // ignore
    }

    if (!storedId) {
      storedId = `guest_${crypto.randomUUID()}`;
      try {
        localStorage.setItem("wsc-player-id", storedId);
      } catch {
        // ignore
      }
    }
    setPlayerId(storedId);
    setDisplayName(storedName);

    fetch("/api/bootstrap", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.categories?.length) setCategories(data.categories);
        if (data.countries?.length) setCountries(data.countries);
        if (data.totals) setTotals(data.totals);
        const preferred = storedCountry || data.detectedCountry || "IN";
        setCountryCode(preferred);
      })
      .catch(() => {});

    loadLeaderboard();
    loadPlayerStats(storedId);
  }, [loadLeaderboard, loadPlayerStats]);

  const submitAnswer = useCallback(
    async (optionId: string | null) => {
      if (!sessionId || !round[idx] || feedback !== null) return;
      setSelectedId(optionId ?? "__timeout__");
      const elapsed = Math.min(20000, Math.max(0, Date.now() - questionStartRef.current));
      try {
        const res = await fetch(`/api/sessions/${sessionId}/answer`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            playerId,
            position: round[idx].position,
            selectedOptionId: optionId,
            responseMs: elapsed,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "Failed to record answer");
          return;
        }
        setFeedback(data);
        setRoundScore(data.totalPoints);
      } catch {
        setError("Network error while verifying answer");
      }
    },
    [sessionId, round, idx, feedback, playerId]
  );

  useEffect(() => {
    if (!playing || done || feedback !== null) return;
    const timer = window.setInterval(() => {
      setTime((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void submitAnswer(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, done, feedback, idx, submitAnswer]);

  async function startRound() {
    setLoading(true);
    setError(null);
    try {
      localStorage.setItem("wsc-display-name", displayName);
      localStorage.setItem("wsc-country", countryCode);
    } catch {
      // ignore
    }

    try {
      const res = await fetch("/api/sessions/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          playerId,
          displayName,
          countryCode,
          category: cat,
          difficulty,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not start round");
        setLoading(false);
        return;
      }
      setSessionId(data.sessionId);
      setRound(data.questions ?? []);
      setOpponent(data.opponent ?? null);
      setIdx(0);
      setTime(20);
      setSelectedId(null);
      setFeedback(null);
      setRoundScore(0);
      setDone(false);
      setPlaying(true);
      questionStartRef.current = Date.now();
    } catch {
      setError("Could not reach the arena server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function nextQuestion() {
    if (idx >= round.length - 1) {
      setDone(true);
      setPlaying(false);
      void loadLeaderboard();
      void loadPlayerStats(playerId);
    } else {
      setIdx((v) => v + 1);
      setSelectedId(null);
      setFeedback(null);
      setTime(20);
      questionStartRef.current = Date.now();
    }
  }

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leaderboardCountries;
    return leaderboardCountries.filter(
      (c) =>
        c.country_name.toLowerCase().includes(q) ||
        c.country_code.toLowerCase().includes(q)
    );
  }, [leaderboardCountries, search]);

  const currentQuestion = round[idx];
  const simulatedOpponentScore = opponent
    ? Math.round((opponent.targetPoints * (idx + (feedback ? 1 : 0))) / Math.max(1, round.length))
    : 0;

  return (
    <main className="site">
      <div className="topline">
        <i /> LIVE ON AWS AP-SOUTH-1 &amp; VERCEL <span>{totals.question_count.toLocaleString()} VERIFIED QUESTIONS · {totals.completed_rounds.toLocaleString()} ROUNDS PLAYED</span>
      </div>

      <header className="nav wrap">
        <a className="brand" href="#">
          <b>W</b> WORLD&apos;S SMARTEST COUNTRIES
        </a>
        <nav>
          <a href="#how">Format</a>
          <a href="#rankings">Global Rankings</a>
          <a className="navbtn" href="#play">
            Enter Arena ↗
          </a>
        </nav>
      </header>

      <section className="hero wrap">
        <div>
          <label>✳ &nbsp; GLOBAL KNOWLEDGE ARENA</label>
          <h1>
            Represent your
            <br />
            <em>country&apos;s mind.</em>
          </h1>
          <p>
            Compete in fast five-question duels against global challengers. Every verified answer
            earns speed-weighted points for you and your country on the live world leaderboard.
          </p>
          <div className="actions">
            <a className="primary" href="#play">
              Play 5-Question Match →
            </a>
            <a href="#rankings">View live standings ↓</a>
          </div>
          <small>
            Server-verified scoring in PostgreSQL · No client-side answer keys · Auto country detection
          </small>
        </div>

        <div className="art">
          <div className="planet">W</div>
          <div className="float f1">
            <b>{totals.question_count.toLocaleString()}</b>
            <small>CURATED QUESTIONS</small>
          </div>
          <div className="float f2">
            <b>20s</b>
            <small>SPEED BONUS TIMER</small>
          </div>
          <div className="artfoot">ONE WORLD. VERIFIED SCORING.</div>
        </div>
      </section>

      <div className="ticker">
        GEOGRAPHY ✳ SCIENCE ✳ HISTORY ✳ MATHEMATICS ✳ TECHNOLOGY ✳ NATURE ✳ 1V1 ARENA DUELS ✳ LIVE COUNTRY STANDINGS ✳
      </div>

      <section className="wrap how" id="how">
        <div>
          <label>THE FORMAT</label>
          <h2>
            Fast rounds.
            <br />
            <em>Auditable trust.</em>
          </h2>
        </div>
        <div className="steps">
          <article>
            <b>01</b>
            <h3>Pick your mode &amp; flag</h3>
            <p>
              Your country is auto-detected from edge headers. Play a 1v1 Arena Duel, a Ranked
              Country Run, or warm up in Practice.
            </p>
          </article>
          <article>
            <b>02</b>
            <h3>Answer under pressure</h3>
            <p>
              Five questions, 20 seconds each. Correct answers earn 100 base points plus up to 50
              speed bonus and difficulty points.
            </p>
          </article>
          <article>
            <b>03</b>
            <h3>Climb the world table</h3>
            <p>
              Every answer is validated server-side and recorded as an immutable scoring event in
              PostgreSQL.
            </p>
          </article>
        </div>
      </section>

      <section className="play" id="play">
        <div className="wrap playgrid">
          <div>
            <label>CHALLENGER PROFILE</label>
            <h2>
              Ready to
              <br />
              <em>score points?</em>
            </h2>
            <p>
              Set your display name and country flag. Your stats and match history persist in the
              arena database.
            </p>

            <label className="field">DISPLAY NAME</label>
            <input
              type="text"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Challenger"
              disabled={playing}
            />

            <label className="field">YOUR COUNTRY</label>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              disabled={playing}
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {countryFlag(c.code)} {c.name}
                </option>
              ))}
            </select>

            <div className="stats">
              <div>
                <b>{playerStats.rounds_played}</b>
                <small>ROUNDS PLAYED</small>
              </div>
              <div>
                <b>{playerStats.best_round}</b>
                <small>BEST ROUND PTS</small>
              </div>
              <div>
                <b>{playerStats.total_points}</b>
                <small>CAREER PTS</small>
              </div>
            </div>
            <small className="note">
              Country snapshot is locked when each match starts so historical rankings remain fair.
            </small>
          </div>

          <div className="game">
            {!playing && !done && (
              <>
                <label>KNOWLEDGE ARENA · SERVER-VERIFIED</label>
                <div className="star">✳</div>
                <h3>
                  Five questions.
                  <br />
                  Up to 1,050 points.
                </h3>
                <p>Select a match mode and subject category to enter the arena.</p>

                <label className="field">MATCH MODE</label>
                <div className="modes">
                  <button
                    type="button"
                    className={mode === "multiplayer" ? "active" : ""}
                    onClick={() => setMode("multiplayer")}
                  >
                    <strong>1v1 Arena Duel</strong>
                    <span>Head-to-head vs global challenger</span>
                  </button>
                  <button
                    type="button"
                    className={mode === "ranked" ? "active" : ""}
                    onClick={() => setMode("ranked")}
                  >
                    <strong>Ranked Country Run</strong>
                    <span>Solo sprint for country points</span>
                  </button>
                  <button
                    type="button"
                    className={mode === "practice" ? "active" : ""}
                    onClick={() => setMode("practice")}
                  >
                    <strong>Practice Warm-Up</strong>
                    <span>Sharpen accuracy by topic</span>
                  </button>
                </div>

                <label className="field">SUBJECT CATEGORY</label>
                <div className="cats">
                  <button
                    type="button"
                    className={cat === "all" ? "active" : ""}
                    onClick={() => setCat("all")}
                  >
                    All Subjects
                  </button>
                  {categories.map((c) => (
                    <button
                      type="button"
                      className={cat === c.slug ? "active" : ""}
                      key={c.slug}
                      onClick={() => setCat(c.slug)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>

                <label className="field">DIFFICULTY LEVEL</label>
                <div className="cats">
                  {[
                    { value: "all" as const, label: "All Levels" },
                    { value: 1, label: "Lv 1 · Beginner" },
                    { value: 2, label: "Lv 2 · Intermediate" },
                    { value: 3, label: "Lv 3 · Challenging" },
                    { value: 4, label: "Lv 4 · Expert" },
                    { value: 5, label: "Lv 5 · Grandmaster" },
                  ].map((lvl) => (
                    <button
                      type="button"
                      key={String(lvl.value)}
                      className={difficulty === lvl.value ? "active" : ""}
                      onClick={() => setDifficulty(lvl.value)}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>

                {error && <div className="err">{error}</div>}

                <button
                  type="button"
                  className="primary"
                  onClick={() => void startRound()}
                  disabled={loading}
                >
                  {loading ? "Starting match..." : "Start 5-Question Round →"}
                </button>
                <small>
                  5 QUESTIONS · 20 SECONDS EACH · SPEED + DIFFICULTY BONUS
                </small>
              </>
            )}

            {playing && currentQuestion && (
              <>
                {opponent && (
                  <div className="duelbar">
                    <span>
                      {countryFlag(countryCode)} <b>{displayName}</b>: {roundScore} pts
                    </span>
                    <span>VS</span>
                    <span>
                      {countryFlag(opponent.countryCode)} <b>{opponent.displayName}</b>:{" "}
                      {simulatedOpponentScore} pts
                    </span>
                  </div>
                )}

                <div className="qtop">
                  <span>
                    QUESTION {idx + 1} / {round.length} · SCORE {roundScore} PTS
                  </span>
                  <b>◷ 00:{String(time).padStart(2, "0")}</b>
                </div>
                <div className="progress">
                  <i
                    style={{
                      width: `${((idx + (feedback ? 1 : 0)) / Math.max(1, round.length)) * 100}%`,
                    }}
                  />
                </div>

                <div className="qmeta">
                  <span>{currentQuestion.category.toUpperCase()}</span>
                  <span>
                    LEVEL {currentQuestion.difficulty}/5 ·{" "}
                    {["", "BEGINNER", "INTERMEDIATE", "CHALLENGING", "EXPERT", "GRANDMASTER"][
                      currentQuestion.difficulty
                    ] ?? "RANKED"}
                  </span>
                </div>

                <h3>{currentQuestion.prompt}</h3>

                <div className="answers">
                  {currentQuestion.options.map((opt, n) => {
                    let cls = "";
                    if (feedback) {
                      if (opt.id === feedback.correctOptionId) cls = "right";
                      else if (selectedId === opt.id && !feedback.isCorrect) cls = "wrong";
                    }
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={feedback !== null || selectedId !== null}
                        className={cls}
                        onClick={() => void submitAnswer(opt.id)}
                      >
                        <b>{String.fromCharCode(65 + n)}</b>
                        {opt.text}
                      </button>
                    );
                  })}
                </div>

                {error && <div className="err">{error}</div>}

                {feedback && (
                  <div className="explain">
                    <strong>
                      {feedback.isCorrect
                        ? `Correct (+${feedback.pointsAwarded} pts).`
                        : selectedId === "__timeout__"
                          ? "Time's up (0 pts)."
                          : "Not quite (0 pts)."}
                    </strong>{" "}
                    {feedback.explanation}
                    <button type="button" onClick={nextQuestion}>
                      {idx === round.length - 1 ? "Finish & Update Standings →" : "Next question →"}
                    </button>
                  </div>
                )}
              </>
            )}

            {done && (
              <div className="result">
                <label>MATCH COMPLETE · RECORDED TO POSTGRESQL</label>
                <strong>
                  {roundScore}
                  <small> pts</small>
                </strong>
                <h3>
                  {opponent
                    ? roundScore >= opponent.targetPoints
                      ? `You defeated ${opponent.displayName}!`
                      : `${opponent.displayName} edged ahead (${opponent.targetPoints} pts).`
                    : roundScore >= 500
                      ? "Outstanding round!"
                      : "Solid effort!"}
                </h3>
                <p>
                  {countryFlag(countryCode)} Your points have been added to your country&apos;s
                  verified standing.
                </p>
                <button type="button" className="primary" onClick={() => void startRound()}>
                  Play again ↻
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    setDone(false);
                    setPlaying(false);
                  }}
                >
                  Change mode / topic
                </button>
                <small>
                  Session ID: {sessionId} · Verified via AWS Lambda &amp; RDS PostgreSQL
                </small>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="wrap ranking" id="rankings">
        <div className="rankhead">
          <div>
            <label>THE GLOBAL TABLE</label>
            <h2>
              Live country
              <br />
              <em>standings.</em>
            </h2>
          </div>
          <p>
            Aggregated directly from verified match sessions and immutable scoring events in
            PostgreSQL. Play a round above to move your country up the table.
          </p>
        </div>

        <div className="ranktools">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter countries..."
          />
          <button type="button" onClick={() => void loadLeaderboard()}>
            ↻ Refresh live table
          </button>
        </div>

        {filteredCountries.length === 0 ? (
          <div className="empty">
            <b>◎</b>
            <div>
              <strong>No completed rounds yet.</strong>
              <small>
                Be the first challenger to complete a 5-question round and put your country on the
                live leaderboard.
              </small>
            </div>
          </div>
        ) : (
          <div className="rankgrid">
            <div className="board">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>COUNTRY</th>
                    <th className="num">POINTS</th>
                    <th className="num">ROUNDS</th>
                    <th className="num">AVG</th>
                    <th className="num">ACCURACY</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCountries.map((row, i) => (
                    <tr key={row.country_code}>
                      <td>{i + 1}</td>
                      <td>
                        {countryFlag(row.country_code)} <strong>{row.country_name}</strong>
                      </td>
                      <td className="num">{Number(row.total_points).toLocaleString()}</td>
                      <td className="num">{row.rounds_played}</td>
                      <td className="num">{row.avg_score}</td>
                      <td className="num">{row.accuracy_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="board">
              <table>
                <thead>
                  <tr>
                    <th>TOP CHALLENGERS</th>
                    <th className="num">PTS</th>
                    <th className="num">BEST</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboardPlayers.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {countryFlag(p.country_code)} <strong>{p.display_name}</strong>
                      </td>
                      <td className="num">{Number(p.total_points).toLocaleString()}</td>
                      <td className="num">{p.best_round}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <footer>
        <div className="wrap">
          <b>W &nbsp; WORLD&apos;S SMARTEST COUNTRIES</b>
          <span>Curiosity has no borders · Powered by Next.js on Vercel &amp; AWS (ap-south-1)</span>
          <span>© 2026</span>
        </div>
      </footer>
    </main>
  );
}
